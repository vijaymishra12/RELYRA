package dev.relyra;

import java.time.Instant;
import java.util.*;
import javax.crypto.spec.SecretKeySpec;
import java.security.MessageDigest;
import java.nio.charset.StandardCharsets;
import org.springframework.context.annotation.Bean;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.oauth2.jwt.*;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.*;
import com.nimbusds.jose.jwk.source.ImmutableSecret;

@RestController
public class Security {
    final JdbcTemplate db;
    final BCryptPasswordEncoder encoder=new BCryptPasswordEncoder(12);
    final String admin=Objects.requireNonNull(System.getenv("ADMIN_KEY"));
    final SecretKeySpec key;
    long minute;
    int attempts;
    Security(JdbcTemplate db) throws Exception {
        this.db=db;
        if(admin.length()<32) throw new IllegalArgumentException("Generate a longer ADMIN_KEY");
        key=new SecretKeySpec(MessageDigest.getInstance("SHA-256").digest(
            ("relyra-session:"+admin).getBytes(StandardCharsets.UTF_8)),"HmacSHA256");
    }

    @Bean SecurityFilterChain chain(HttpSecurity h) throws Exception {
        return h.csrf(c->c.disable()).sessionManagement(s->s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .authorizeHttpRequests(a->a.requestMatchers(HttpMethod.POST,"/api/login","/api/signup").permitAll()
                .requestMatchers("/api/audit").hasAnyAuthority("SCOPE_ADMIN","SCOPE_DEVOPS")
                .requestMatchers(HttpMethod.GET,"/api/**").authenticated()
                .requestMatchers("/api/members").hasAuthority("SCOPE_ADMIN")
                .requestMatchers("/api/apps","/api/analyze").hasAnyAuthority("SCOPE_ADMIN","SCOPE_DEVOPS","SCOPE_DEVELOPER")
                .requestMatchers("/api/**").hasAnyAuthority("SCOPE_ADMIN","SCOPE_DEVOPS")
                .anyRequest().permitAll())
            .oauth2ResourceServer(s->s.jwt(j->j.decoder(NimbusJwtDecoder.withSecretKey(key).build()))).build();
    }
    record Account(String username,String password,String role){}
    record Registration(String name,String email,String password){}
    long signupMinute;
    int registrations;
    @PostMapping("/api/signup")
    @ResponseStatus(HttpStatus.CREATED)
    synchronized void signup(@RequestBody Registration user){
        long now=Instant.now().getEpochSecond()/60;
        if(now!=signupMinute){signupMinute=now;registrations=0;}
        if(++registrations>10)throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS);
        String name=Objects.toString(user.name,"").strip();
        String email=Objects.toString(user.email,"").strip().toLowerCase(Locale.ROOT);
        if(name.isBlank() || name.length()>80 || email.length()>254 ||
           !email.matches("[a-z0-9._%+-]{1,64}@[a-z0-9-]+(\\.[a-z0-9-]+)+") ||
           user.password==null || user.password.isBlank() || user.password.length()<14 ||
           user.password.getBytes(StandardCharsets.UTF_8).length>72)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        int created=db.update("insert into members(username,hash,role,display_name) values(?,?,'OBSERVER',?) on conflict(username) do nothing",
            email,encoder.encode(user.password),name);
        if(created==0)throw new ResponseStatusException(HttpStatus.CONFLICT);
        audit(email,"Registered observer");
    }
    void audit(String actor,String action){
        db.update("insert into audit(actor,action) values(?,?)",actor,action);
    }
    @PostMapping("/api/members")
    void member(@RequestBody Account a,java.security.Principal user){
        if(!a.username.matches("[a-z][a-z0-9_]{2,30}") || a.username.equals("admin")
            || a.password.length()<14 || a.password.getBytes(StandardCharsets.UTF_8).length>72
            || !Set.of("DEVOPS","DEVELOPER","OBSERVER").contains(a.role))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        db.update("insert into members(username,hash,role) values(?,?,?) on conflict(username) do update set hash=excluded.hash,role=excluded.role",
            a.username,encoder.encode(a.password),a.role);
        audit(user.getName(),"Provision "+a.username+" "+a.role);
    }
    @PostMapping("/api/login")
    synchronized Map<String,String> login(@RequestBody Account a){
        if(a.username!=null)a=new Account(a.username.strip().toLowerCase(Locale.ROOT),a.password,null);
        Instant now=Instant.now();
        if(now.getEpochSecond()/60!=minute){minute=now.getEpochSecond()/60; attempts=0;}
        if(++attempts>20)throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS);
        String role=null;
        if(a.username!=null && a.password!=null && a.password.length()<=128){
            if("admin".equals(a.username) && MessageDigest.isEqual(admin.getBytes(StandardCharsets.UTF_8),a.password.getBytes(StandardCharsets.UTF_8))) role="ADMIN";
            else if(a.password.getBytes(StandardCharsets.UTF_8).length<=72)
                for(var row:db.queryForList("select * from members where username=?",a.username))
                    if(encoder.matches(a.password,(String)row.get("hash")))role=(String)row.get("role");
        }
        if(role==null){audit("anonymous","Rejected sign-in");throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);}
        var claims=JwtClaimsSet.builder().subject(a.username).issuedAt(now).expiresAt(now.plusSeconds(900)).claim("scope",role).build();
        String jwt=new NimbusJwtEncoder(new ImmutableSecret<>(key)).encode(JwtEncoderParameters.from(
            JwsHeader.with(MacAlgorithm.HS256).build(),claims)).getTokenValue();
        audit(a.username,"Sign-in");
        return Map.of("token",jwt,"role",role);
    }
}
