package dev.relyra;

import java.time.*;
import java.util.*;
import java.net.http.HttpClient;
import org.springframework.boot.*;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.jdbc.core.*;
import org.springframework.http.*;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.scheduling.annotation.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.client.RestClient;
import org.springframework.web.server.ResponseStatusException;

@SpringBootApplication
@RestController
@EnableScheduling
@RequestMapping("/api")
public class Control {
    public static void main(String[] args){ SpringApplication.run(Control.class,args); }
    final JdbcTemplate db;
    final RestClient web;
    final Intelligence intelligence;
    final Security security;
    final String key=Objects.requireNonNull(System.getenv("INTERNAL_KEY"));
    final Policy policy=new Policy(Integer.parseInt(env("MIN_SAMPLES","20")),
        Double.parseDouble(env("MAX_ERROR","0.05")), Double.parseDouble(env("MAX_MS","400")),
        Integer.parseInt(env("WINDOW_SECONDS","20")));
    static String env(String name,String fallback){return System.getenv().getOrDefault(name,fallback);}
    Control(JdbcTemplate db, Intelligence intelligence, Security security){
        this.intelligence=intelligence; this.security=security;
        this.db=db;
        var factory=new JdkClientHttpRequestFactory(HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(2)).build());
        factory.setReadTimeout(Duration.ofSeconds(3));
        web=RestClient.builder().requestFactory(factory).build();
    }
    record Route(long revision,int weight,String fault){}
    record Event(long id,Instant at,String state,Route route,String reason){}
    record Sample(double count,double errors,double millis){}
    final RowMapper<Event> mapper=(r,i)->new Event(r.getLong("id"),r.getTimestamp("created").toInstant(),
        r.getString("state"),new Route(r.getLong("revision"),r.getInt("weight"),r.getString("fault")),r.getString("reason"));
    Event last(){return db.queryForObject("select * from journal order by id desc limit 1",mapper);}
    void save(String state,Route r,String reason){
        db.update("insert into journal(state,revision,weight,fault,reason,release_id) values(?,?,?,?,?,(select release_id from journal order by id desc limit 1))",
                state,r.revision,r.weight,r.fault,reason);
        message=reason;
    }
    void request(Event e,int weight,String fault,String reason){
        samples=null;
        save(weight==0?"RESTORING":"APPLYING",new Route(e.route.revision+1,weight,fault),reason);
    }
    String message="Waiting for reconciliation";
    Sample samples;
    long release(){
        return db.queryForObject("select coalesce(release_id,0) from journal order by id desc limit 1",Long.class);
    }
    Policy activePolicy(){
        if(release()>0 && "cautious".equals(db.queryForObject("select profile from releases where id=?",String.class,release())))
            return new Policy(policy.minimum()*2,policy.maxError()/2,policy.maxMillis(),policy.seconds()*2);
        return policy;
    }
    @GetMapping("/status")
    synchronized Object status(){

        return Map.of("events",db.query("select * from journal order by id desc limit 100",mapper),
            "message",message,"samples",Optional.ofNullable(samples),"policy",activePolicy(),"release",release(),
            "mode",env("RELYRA_MODE","Local Live"));
    }
    @PostMapping("/{action}")
    synchronized Event command(java.security.Principal actor,@RequestParam(defaultValue="Orders") String app, @RequestParam(defaultValue="standard") String profile,@PathVariable String action,
                                @RequestParam long id,@RequestParam(defaultValue="off") String fault){

        Event e=last();
        if(e.id!=id) throw conflict();
        security.audit(actor.getName(),"Requested "+action+" at event "+id);
        switch(action){
            case "approve" -> {
                if(!e.state.equals("AWAITING_APPROVAL") || !message.startsWith("Awaiting approval")) throw conflict();
                request(e,100,e.route.fault,"Approved by "+actor.getName());
            }
            case "start" -> {
                if(e.route.weight!=0 || !Set.of("READY","ROLLED_BACK").contains(e.state) || !Set.of("off","error","slow").contains(fault)) throw conflict();
                try {
                    for(String host:List.of("stable","candidate"))
                        web.get().uri("http://"+host+":8080/order").retrieve().toBodilessEntity();
                    if(!confirm(e.route) || read("v1",e.route.revision)==null) throw conflict();
                } catch(Exception ex){throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,"Check gateway, targets and Prometheus");}
                if(!Set.of("standard","cautious").contains(profile))throw conflict();
                long release=intelligence.start(app,actor.getName(),profile);
                samples=null;
                db.update("insert into journal(state,revision,weight,fault,reason,release_id) values('APPLYING',?,10,?,?,?)",
                    e.route.revision+1,fault,"Started by "+actor.getName(),release);
                message="Applying first stage";
            }
            case "pause" -> {
                if(!e.state.equals("WATCHING")) throw conflict();
                save("PAUSED",e.route,"Operator paused progression");
            }
            case "resume" -> {
                if(!e.state.equals("PAUSED")) throw conflict();
                request(e,e.route.weight,e.route.fault,"Resume with fresh samples");
            }
            case "rollback" -> {
                if(e.route.weight==0) throw conflict();
                request(e,0,"off","Operator requested stable traffic");
            }
            default -> throw conflict();
        }
        return last();
    }
    ResponseStatusException conflict(){return new ResponseStatusException(HttpStatus.CONFLICT);}
    boolean confirm(Route r){
        return r.equals(web.put().uri("http://gateway:8080/internal/route").header("X-Key",key)
                .body(r).retrieve().body(Route.class));
    }
    Sample read(String version,long revision){
        String query="{__name__=~\"relyra_revision|relyra_samples|relyra_errors|relyra_elapsed_ms\"}";
        var result=web.get().uri("http://prometheus:9090/api/v1/query?query={q}",query).retrieve()
                .body(tools.jackson.databind.JsonNode.class);
        Map<String,Double> numbers=new HashMap<>();
        for(var item:result.path("data").path("result")){
            var metric=item.path("metric");
            if(Instant.now().getEpochSecond()-item.path("value").get(0).asDouble()>8) return null;
            if(!metric.has("version") || version.equals(metric.path("version").asString()))
                numbers.put(metric.path("__name__").asString(),Double.parseDouble(item.path("value").get(1).asString()));
        }
        if(numbers.size()!=4 || numbers.get("relyra_revision")!=revision) return null;
        return new Sample(numbers.get("relyra_samples"),numbers.get("relyra_errors"),numbers.get("relyra_elapsed_ms"));
    }
    boolean healthy(){
        try {web.get().uri("http://stable:8080/order").retrieve().toBodilessEntity();return true;}
        catch(Exception failure){return false;}
    }
    @Scheduled(fixedDelay=2000)
    synchronized void tick(){
        Event e=last();
        Route r=e.route;
        if(!Set.of("RECOVERY_FAILED","RESTORING","APPLYING","WATCHING","PAUSED","AWAITING_APPROVAL").contains(e.state)) return;
        long age=Duration.between(e.at,Instant.now()).toSeconds();
        if(r.weight==0 && !healthy()){
            message="Stable unhealthy. Routing change withheld. Retrying recovery.";
            if(!e.state.equals("RECOVERY_FAILED"))save("RECOVERY_FAILED",r,message);
            return;
        }
        try {
            if(!confirm(r)) throw new IllegalStateException();
        } catch(Exception failure){
            message="HOLD gateway acknowledgement missing";
            if(age>90 && r.weight==0 && !e.state.equals("RECOVERY_FAILED"))save("RECOVERY_FAILED",r,message);
            if(age>90 && r.weight>0) request(e,0,"off",message);
            return;
        }
        if(r.weight==0){
            if(!healthy()){message="Stable verification pending";return;}
            save("ROLLED_BACK",r,"Gateway confirmed 100% stable traffic");
            return;
        }
        if(e.state.equals("APPLYING")){
            save("WATCHING",r,"Gateway confirmed "+r.weight+"% candidate");
            return;
        }
        Policy policy=activePolicy();
        Sample base=null;
        try { samples=read("v2",r.revision); base=read("v1",r.revision); } catch(Exception ex){samples=null;}
        message=samples==null?"HOLD missing metrics":policy.decide(r.weight,age,samples.count,samples.errors,samples.millis);
        if(samples!=null && samples.count>=policy.minimum() && r.weight<100 && !message.startsWith("ROLLBACK")){
            if(base==null || base.count<policy.minimum())message="HOLD insufficient baseline";
            else if(samples.millis/samples.count>Math.max(150,base.millis/base.count*3))
                message="ROLLBACK relative latency regression";
        }
        db.update("insert into observations(release_id,revision,weight,samples,errors,millis,baseline,base_errors,base_ms,decision) values(?,?,?,?,?,?,?,?,?,?)",
            release(),r.revision,r.weight,samples==null?null:(long)samples.count,samples==null?null:(long)samples.errors,
            samples==null?null:(long)samples.millis,base==null?null:(long)base.count,base==null?null:(long)base.errors,base==null?null:(long)base.millis,message);
        String evidence=message+" · "+samples+" · "+policy;
        if(message.startsWith("ROLLBACK")) request(e,0,"off",evidence);
        else if(message.startsWith("HOLD")){
            if(age>policy.seconds()+90) request(e,0,"off","Observation timeout · "+evidence);
        } else if(e.state.equals("PAUSED")) message="Paused by operator";
        else if(e.state.equals("AWAITING_APPROVAL"))message="Awaiting approval for 100%";
        else if(r.weight==50 && Boolean.TRUE.equals(db.queryForObject("select approval from releases where id=?",Boolean.class,release())))
            save("AWAITING_APPROVAL",r,"Approval required before 100%");
        else if(r.weight==100) save("SUCCESS",r,evidence);
        else request(e,r.weight==10?50:100,r.fault,evidence);
    }
}
