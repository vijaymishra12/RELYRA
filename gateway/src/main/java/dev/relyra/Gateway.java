package dev.relyra;

import java.net.URI;
import java.nio.file.*;
import java.util.*;
import java.util.concurrent.ThreadLocalRandom;
import io.micrometer.core.instrument.MeterRegistry;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.cloud.gateway.route.*;
import org.springframework.cloud.gateway.route.builder.RouteLocatorBuilder;
import org.springframework.cloud.gateway.filter.OrderedGatewayFilter;
import org.springframework.context.annotation.Bean;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import static org.springframework.cloud.gateway.support.ServerWebExchangeUtils.GATEWAY_REQUEST_URL_ATTR;

@SpringBootApplication
@RestController
public class Gateway {
    public static void main(String[] args) { SpringApplication.run(Gateway.class,args); }
    record Config(long revision,int weight,String fault) {}
    static class Stats {
        volatile long count, errors, millis;
        synchronized void complete(boolean error,long start) {
            count++;
            if(error) errors++;
            millis += (System.nanoTime()-start)/1000000;
        }
    }
    record State(Config config,Stats stable,Stats candidate) {
        State(Config c) { this(c,new Stats(),new Stats()); }
        Stats stats(String v) { return v.equals("v2") ? candidate : stable; }
    }
    final Path path = Path.of(System.getenv().getOrDefault("CONFIG_PATH","route.properties"));
    final String token = Objects.requireNonNull(System.getenv("INTERNAL_KEY"));
    volatile State current;
    final TrafficAdapter traffic=TrafficAdapter.select();
    @jakarta.annotation.PreDestroy void shutdown(){traffic.close();}
    final MeterRegistry meters;
    String signed(String id){
        try{
            var mac=javax.crypto.Mac.getInstance("HmacSHA256");
            mac.init(new javax.crypto.spec.SecretKeySpec(token.getBytes(java.nio.charset.StandardCharsets.UTF_8),"HmacSHA256"));
            return id+"."+HexFormat.of().formatHex(mac.doFinal(id.getBytes(java.nio.charset.StandardCharsets.UTF_8)));
        }catch(java.security.GeneralSecurityException ex){throw new IllegalStateException(ex);}
    }
    int bucket(org.springframework.web.server.ServerWebExchange exchange){
        if(!"true".equalsIgnoreCase(System.getenv("STICKY")))return ThreadLocalRandom.current().nextInt(100);
        var cookie=exchange.getRequest().getCookies().getFirst("RELYRA_SESSION");
        String id=UUID.randomUUID().toString();
        if(cookie!=null && cookie.getValue().matches("[0-9a-f-]{36}\\.[0-9a-f]{64}") &&
            java.security.MessageDigest.isEqual(signed(cookie.getValue().substring(0,36)).getBytes(),cookie.getValue().getBytes()))
            id=cookie.getValue().substring(0,36);
        else exchange.getResponse().addCookie(ResponseCookie.from("RELYRA_SESSION",signed(id)).path("/order").httpOnly(true).sameSite("Strict").build());
        return Math.floorMod(signed(id).substring(37).hashCode(),100);
    }

    Gateway(MeterRegistry registry) throws Exception {
        meters=registry;
        Config initial = new Config(0,0,"off");
        if(Files.exists(path)) {
            String[] parts = Files.readString(path).split(",");
            initial = new Config(Long.parseLong(parts[0]),Integer.parseInt(parts[1]),parts[2]);
        }
        current = new State(initial);
        registry.gauge("relyra_revision",this,g->g.current.config.revision);
        for(String v : List.of("v1","v2")) {
            var tags = io.micrometer.core.instrument.Tags.of("version",v);
            registry.gauge("relyra_samples",tags,this,g->g.current.stats(v).count);
            registry.gauge("relyra_errors",tags,this,g->g.current.stats(v).errors);
            registry.gauge("relyra_elapsed_ms",tags,this,g->g.current.stats(v).millis);
        }
    }

    @PutMapping("/internal/route")
    reactor.core.publisher.Mono<Config> apply(@RequestHeader("X-Key") String key,@RequestBody Config c) {
        return reactor.core.publisher.Mono.fromCallable(()->commit(key,c))
            .subscribeOn(reactor.core.scheduler.Schedulers.boundedElastic());
    }
    synchronized Config commit(String key,Config c) throws Exception {
        if (!token.equals(key)) throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        if (current.config.equals(c)){ traffic.confirm(c); return c; }
        if (c.revision <= current.config.revision || !List.of(0,10,50,100).contains(c.weight)
                || !List.of("off","slow","error").contains(c.fault))
            throw new ResponseStatusException(HttpStatus.CONFLICT);
        traffic.confirm(c);
        Path tmp = path.resolveSibling("pending");
        Files.writeString(tmp,c.revision+","+c.weight+","+c.fault);
        Files.move(tmp,path,StandardCopyOption.REPLACE_EXISTING,StandardCopyOption.ATOMIC_MOVE);
        current = new State(c);
        return c;
    }

    @Bean RouteLocator routes(RouteLocatorBuilder b) {
        return b.routes().route("order",r->r.path("/order").and().method(HttpMethod.GET)
            .filters(f->f.filter(new OrderedGatewayFilter((exchange,chain)->{
                State s=current;
                boolean selected=bucket(exchange)<s.config.weight;
                String host=traffic.destination(selected);
                exchange.getAttributes().put(GATEWAY_REQUEST_URL_ATTR, URI.create(
                    System.getenv().getOrDefault(host.toUpperCase(Locale.ROOT)+"_URL","http://"+host+":8080")+"/order"));
                var request=exchange.getRequest().mutate().headers(h->{
                    h.remove("Authorization");
                    h.remove("Cookie");
                    h.set("X-Lab",selected || traffic instanceof Mesh?s.config.fault:"off");
                }).build();
                long start=System.nanoTime();
                return chain.filter(exchange.mutate().request(request).build()).doFinally(signal->{
                    var status=exchange.getResponse().getStatusCode();
                    boolean candidate=traffic instanceof Mesh?
                        !"v1".equals(exchange.getResponse().getHeaders().getFirst("X-Release-Version")):selected;
                    Stats stats=candidate?s.candidate:s.stable;
                    io.micrometer.core.instrument.Timer.builder("relyra_latency").publishPercentileHistogram()
                        .tag("version",candidate?"v2":"v1").register(meters)
                        .record(System.nanoTime()-start,java.util.concurrent.TimeUnit.NANOSECONDS);
                    meters.counter("relyra_responses","version",candidate?"v2":"v1","class",
                        status==null?"unknown":status.value()/100+"xx").increment();
                    stats.complete(signal!=reactor.core.publisher.SignalType.ON_COMPLETE ||
                            status==null || status.is5xxServerError(),start);
                });
            },10001))).uri("http://stable:8080")).build();
    }
}
