package dev.relyra;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.web.bind.annotation.*;
import org.springframework.http.ResponseEntity;

@SpringBootApplication
@RestController
public class Demo {
    public static void main(String[] args) { SpringApplication.run(Demo.class,args); }

    @GetMapping("/order")
    ResponseEntity<String> order(@RequestHeader(value="X-Lab",defaultValue="off") String fault)
            throws InterruptedException {
        String version = System.getenv("VERSION");
        if ("v2".equals(version)) {
            if ("slow".equals(fault)) Thread.sleep(900);
            if ("error".equals(fault)) return ResponseEntity.status(503).header("X-Release-Version",version).body(version);
        }
        return ResponseEntity.ok().header("X-Release-Version",version).body(version);
    }
}
