package dev.relyra;

import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;
class PolicyTest {
    Policy p = new Policy(20, .05, 400, 15);
    @Test void holds() {
        assertTrue(p.decide(10,30,19,0,0).startsWith("HOLD"));
        assertTrue(p.decide(10,30,Double.NaN,0,0).startsWith("HOLD"));
    }
    @Test void unsafe() {
        assertTrue(p.decide(50,20,20,2,0).startsWith("ROLLBACK"));
        assertTrue(p.decide(100,20,20,0,8001).startsWith("ROLLBACK"));
    }
    @Test void stages() {
        assertTrue(p.decide(10,15,20,1,8000).startsWith("ADVANCE"));
        assertTrue(p.decide(100,14,20,0,0).startsWith("HOLD"));
        assertTrue(p.decide(100,15,20,0,0).startsWith("SUCCESS"));
    }
}
