package dev.relyra;

import java.util.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import java.security.Principal;

@RestController
@RequestMapping("/api")
class Intelligence {
    final JdbcTemplate db;
    Intelligence(JdbcTemplate db){this.db=db;}
    record App(String name,String environment,String stable,String candidate,String repository,String git,String migration,boolean approval){}
    record Risk(int score,String band,List<String> reasons,boolean blocked){}
    static Risk assess(String sql,int failures,int total){
        String normalized=sql.replaceAll("(?s)/\\*.*?\\*/"," ").replaceAll("--[^\\n]*"," ").toUpperCase(Locale.ROOT).replaceAll("\\s+"," ");
        var reasons=new ArrayList<String>();
        int score=total==0?10:Math.round(40f*failures/total);
        reasons.add(total==0?"No outcome history (+10)":failures+" automatic failures in "+total+" outcomes (+"+score+")");
        boolean block=normalized.matches(".*\\b(DROP|TRUNCATE|RENAME|DELETE|ALTER COLUMN|SET NOT NULL|CHANGE COLUMN)\\b.*");
        if(block){score+=60;reasons.add("Potentially destructive migration (+60). Expand first and contract after retiring v1.");}
        else if(normalized.matches(".*\\b(ALTER|UPDATE|CREATE INDEX|LOCK)\\b.*")){
            score+=25;reasons.add("Review locking and backfill duration (+25)");
        }
        return new Risk(score,score>=75?"Critical":score>=50?"High":score>=25?"Medium":"Low",reasons,block);
    }
    Risk risk(String app,String sql){
        var counts=db.queryForMap("""
            select count(*) filter(where state='RESTORING') failures,count(*) total from journal j
            join releases r on r.id=j.release_id where app=? and
            (state='SUCCESS' or (state='RESTORING' and reason not like 'Operator%'))
            """,app);
        return assess(sql,((Number)counts.get("failures")).intValue(),((Number)counts.get("total")).intValue());
    }
    @PostMapping("/analyze") Risk analyze(@RequestBody App a){
        if(a.migration==null || a.migration.length()>16000)throw bad();
        return risk(a.name,a.migration);
    }
    ResponseStatusException bad(){return new ResponseStatusException(HttpStatus.BAD_REQUEST);}
    @PostMapping("/apps") Risk create(@RequestBody App a,Principal actor){
        if(a.name==null || !a.name.matches("[A-Za-z][A-Za-z0-9_-]{1,39}") ||
            !Set.of("development","staging","production").contains(a.environment) ||
            !a.stable.matches("[\\w.-]{1,40}") || !a.candidate.matches("[\\w.-]{1,40}") ||
            a.stable.equals(a.candidate) || !a.git.matches("([a-fA-F0-9]{7,40})?") ||
            !a.repository.matches("(https://[a-zA-Z0-9./_-]{1,180})?"))throw bad();
        var result=analyze(a);
        if(db.update("insert into apps values(?,?,?,?,?,?,?,?,?) on conflict do nothing",a.name,a.environment,a.stable,
            a.candidate,a.repository,a.git,a.migration,a.approval||a.environment.equals("production"),actor.getName())==0)
            throw new ResponseStatusException(HttpStatus.CONFLICT);
        return result;
    }
    @GetMapping("/apps") List<Map<String,Object>> apps(){
        return db.queryForList("select name,environment,stable,candidate,repository,git,approval from apps order by name");
    }
    @GetMapping("/risk") Risk check(@RequestParam String app){
        return risk(app,db.queryForObject("select migration from apps where name=?",String.class,app));
    }
    long start(String app,String actor,String profile){
        var a=db.queryForMap("select * from apps where name=?",app);
        var risk=risk(app,(String)a.get("migration"));
        if(risk.blocked)throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY);
        return db.queryForObject("""
            insert into releases(app,actor,profile,risk,evidence,approval,git,stable,candidate)
            values(?,?,?,?,?,?,?,?,?) returning id
            """,Long.class,app,actor,profile,risk.score,String.join(" / ",risk.reasons),a.get("approval"),a.get("git"),a.get("stable"),a.get("candidate"));
    }
    @GetMapping("/history") List<Map<String,Object>> history(){
        return db.queryForList("""
            select r.*, (select state from journal where release_id=r.id order by id desc limit 1) state
            from releases r order by id desc limit 100
            """);
    }
    @GetMapping("/passport") Map<String,Object> passport(@RequestParam long release){
        return Map.of("release",db.queryForMap("select * from releases where id=?",release),
            "events",db.queryForList("select created,state,weight,revision,reason from journal where release_id=? order by id",release),
            "timeline",db.queryForList("select * from observations where release_id=? order by id limit 2000",release));
    }
    @GetMapping("/audit") List<Map<String,Object>> audit(){
        return db.queryForList("select * from audit order by id desc limit 100");
    }
    @GetMapping("/resources") Object resources(){
        var os=(com.sun.management.OperatingSystemMXBean)java.lang.management.ManagementFactory.getOperatingSystemMXBean();
        var rt=Runtime.getRuntime();
        return Map.of("cpu",os.getProcessCpuLoad(),"heap",rt.totalMemory()-rt.freeMemory(),"limit",rt.maxMemory(),
            "database",db.queryForObject("select 1",Integer.class)==1);
    }
}
