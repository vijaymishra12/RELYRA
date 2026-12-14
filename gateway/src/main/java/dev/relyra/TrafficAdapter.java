package dev.relyra;

import io.fabric8.kubernetes.api.model.GenericKubernetesResource;
import io.fabric8.kubernetes.client.*;
import io.fabric8.kubernetes.client.dsl.base.ResourceDefinitionContext;
import java.util.*;

interface TrafficAdapter extends AutoCloseable {
    void confirm(Gateway.Config config);
    String destination(boolean candidate);
    default void close(){}
    static TrafficAdapter select(){
        if("true".equals(System.getenv("ISTIO_ENABLED")))return new Mesh();
        return new TrafficAdapter(){
            public void confirm(Gateway.Config config){}
            public String destination(boolean candidate){return candidate?"candidate":"stable";}
        };
    }
}

final class Mesh implements TrafficAdapter {
    static final String REV="relyra.io/revision";
    static final ResourceDefinitionContext VS=new ResourceDefinitionContext.Builder()
        .withGroup("networking.istio.io").withVersion("v1").withKind("VirtualService")
        .withPlural("virtualservices").withNamespaced(true).build();
    final KubernetesClient client=new KubernetesClientBuilder().build();
    final String namespace=Objects.requireNonNull(System.getenv("POD_NAMESPACE"));
    public String destination(boolean candidate){return "orders";}
    public void close(){client.close();}
    static Map<String,Object> split(int weight){
        if(weight<0||weight>100)throw new IllegalArgumentException();
        return Map.of("hosts",List.of("orders"),"http",List.of(Map.of("route",List.of(
            Map.of("destination",Map.of("host","orders","subset","stable"),"weight",100-weight),
            Map.of("destination",Map.of("host","orders","subset","candidate"),"weight",weight)))));
    }
    static boolean matches(GenericKubernetesResource item, Gateway.Config config){
        return item!=null && Long.toString(config.revision()).equals(item.getMetadata().getAnnotations().get(REV))
            && split(config.weight()).equals(item.getAdditionalProperties().get("spec"));
    }
    public void confirm(Gateway.Config config){
        var route=client.genericKubernetesResources(VS).inNamespace(namespace).withName("orders");
        var current=Objects.requireNonNull(route.get(),"VirtualService orders missing");
        var annotations=current.getMetadata().getAnnotations();
        if(matches(current,config))return;
        if(Long.parseLong(annotations.get(REV))>=config.revision())
            throw new IllegalStateException("Conflicting mesh revision");
        annotations.put(REV,Long.toString(config.revision()));
        current.setAdditionalProperty("spec",split(config.weight()));
        client.resource(current).inNamespace(namespace).lockResourceVersion(current.getMetadata().getResourceVersion()).update();
        if(!matches(route.get(),config))throw new IllegalStateException("Mesh confirmation failed");
    }
}
