package dev.relyra;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;
class IntelligenceTest {
    @Test void blockDestructiveChangesRegardlessOfHistory(){
        for(String sql:new String[]{"DROP TABLE orders","alter table t drop column c","TRUNCATE t","alter table t alter column a type bigint"})
            assertTrue(Intelligence.assess(sql,0,20).blocked());
    }
    @Test void distinguishExpansionFromContraction(){
        var expansion=Intelligence.assess("alter table t add column note text",0,5);
        assertFalse(expansion.blocked());
        assertEquals(25,expansion.score());
        assertEquals(20,Intelligence.assess("",1,2).score());
        assertEquals(100,Intelligence.assess("drop table t",5,5).score());
    }
}
