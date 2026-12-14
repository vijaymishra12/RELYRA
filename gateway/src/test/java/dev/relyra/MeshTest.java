package dev.relyra;
import org.junit.jupiter.api.Test;
import io.fabric8.kubernetes.api.model.*;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
class MeshTest {
 @Test void checksRevisionAndWeights(){
    var resource=new GenericKubernetesResource();
    resource.setMetadata(new ObjectMetaBuilder().addToAnnotations(Mesh.REV,"5").build());
    resource.setAdditionalProperty("spec",Mesh.split(50));
    assertTrue(Mesh.matches(resource,new Gateway.Config(5,50,"off")));
    assertFalse(Mesh.matches(resource,new Gateway.Config(4,50,"off")));
    assertFalse(Mesh.matches(resource,new Gateway.Config(5,10,"off")));
    assertThrows(IllegalArgumentException.class,()->Mesh.split(101));
    assertThrows(IllegalArgumentException.class,()->Mesh.split(-1));
 }
}
