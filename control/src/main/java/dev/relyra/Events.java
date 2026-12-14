package dev.relyra;

import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.http.*;
import org.springframework.web.server.ResponseStatusException;
import java.util.concurrent.ConcurrentHashMap;
import java.time.Instant;

@RestController
class Events {
    final Control controller;
    final ConcurrentHashMap<SseEmitter,Instant> subscribers=new ConcurrentHashMap<>();
    Events(Control controller){this.controller=controller;}
    @GetMapping(value="/api/events",produces=MediaType.TEXT_EVENT_STREAM_VALUE)
    synchronized SseEmitter open(JwtAuthenticationToken jwt){
        if(subscribers.size()>=32)throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS);
        var emitter=new SseEmitter(60000L);
        subscribers.put(emitter,jwt.getToken().getExpiresAt());
        emitter.onCompletion(()->subscribers.remove(emitter));
        emitter.onTimeout(()->subscribers.remove(emitter));
        emitter.onError(ex->subscribers.remove(emitter));
        return emitter;
    }
    @Scheduled(fixedDelay=2000)
    void send(){
        if(subscribers.isEmpty())return;
        var event=controller.last();
        subscribers.forEach((emitter,expiry)->{
            try{
                if(!Instant.now().isBefore(expiry)){
                    subscribers.remove(emitter);
                    emitter.complete();
                }else emitter.send(SseEmitter.event().id(Long.toString(event.id())).name("journal").data(event));
            }catch(Exception ex){subscribers.remove(emitter);}
        });
    }
}
