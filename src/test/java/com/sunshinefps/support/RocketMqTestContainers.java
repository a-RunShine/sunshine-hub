package com.sunshinefps.support;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.net.ServerSocket;
import java.time.Duration;
import org.testcontainers.containers.FixedHostPortGenericContainer;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.containers.Network;
import org.testcontainers.containers.wait.strategy.Wait;
import org.testcontainers.images.builder.Transferable;

public final class RocketMqTestContainers {

    private static final String IMAGE = "apache/rocketmq:5.3.1";

    private static final Network NETWORK = Network.newNetwork();

    private static final int BROKER_PORT = freePort();

    private static final GenericContainer<?> NAMESRV =
            new GenericContainer<>(IMAGE)
                    .withNetwork(NETWORK)
                    .withNetworkAliases("namesrv")
                    .withExposedPorts(9876)
                    .withEnv("JAVA_OPT_EXT", "-Xms128m -Xmx256m")
                    .withCommand("sh", "mqnamesrv")
                    .waitingFor(
                            Wait.forLogMessage(".*The Name Server boot success.*", 1)
                                    .withStartupTimeout(Duration.ofMinutes(2)));

    // broker 注册到 namesrv 的地址要能被宿主机客户端连上，所以宿主机端口与容器监听端口固定为同一个号。
    private static final GenericContainer<?> BROKER =
            new FixedHostPortGenericContainer<>(IMAGE)
                    .withFixedExposedPort(BROKER_PORT, BROKER_PORT)
                    .withNetwork(NETWORK)
                    .withEnv("NAMESRV_ADDR", "namesrv:9876")
                    .withEnv("JAVA_OPT_EXT", "-Xms256m -Xmx512m -Xmn128m")
                    .withCopyToContainer(
                            Transferable.of(brokerConfig(BROKER_PORT)),
                            "/home/rocketmq/broker.conf")
                    .withCommand(
                            "sh",
                            "mqbroker",
                            "-n",
                            "namesrv:9876",
                            "-c",
                            "/home/rocketmq/broker.conf")
                    .waitingFor(
                            Wait.forSuccessfulCommand(
                                            "sh mqadmin clusterList -n namesrv:9876 | grep -q broker-a")
                                    .withStartupTimeout(Duration.ofMinutes(2)));

    static {
        NAMESRV.start();
        BROKER.start();
    }

    private RocketMqTestContainers() {}

    public static String namesrvAddress() {
        return NAMESRV.getHost() + ":" + NAMESRV.getMappedPort(9876);
    }

    private static String brokerConfig(int listenPort) {
        return """
                brokerClusterName=DefaultCluster
                brokerName=broker-a
                brokerId=0
                brokerRole=ASYNC_MASTER
                flushDiskType=ASYNC_FLUSH
                autoCreateTopicEnable=true
                autoCreateSubscriptionGroup=true
                brokerIP1=127.0.0.1
                listenPort=%d
                """
                .formatted(listenPort);
    }

    private static int freePort() {
        try (ServerSocket socket = new ServerSocket(0)) {
            socket.setReuseAddress(true);
            return socket.getLocalPort();
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }
}
