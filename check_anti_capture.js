// ================================
// 0. 基础信息
// ================================
console.log("==== [Probe] Network Restriction Detection ====");

// ================================
// 1. Java 层网络栈探测
// ================================
Java.perform(function () {

    // ---------- OkHttp ----------
    try {
        var OkHttpClient = Java.use("okhttp3.OkHttpClient");
        console.log("[+] OkHttp detected");
    } catch (e) {
        console.log("[-] OkHttp NOT detected");
    }

    // ---------- HttpURLConnection ----------
    try {
        Java.use("java.net.HttpURLConnection");
        console.log("[+] HttpURLConnection detected");
    } catch (e) {
        console.log("[-] HttpURLConnection NOT detected");
    }

    // ---------- Proxy usage ----------
    try {
        var Proxy = Java.use("java.net.Proxy");
        Proxy.$init.overload(
            "java.net.Proxy$Type",
            "java.net.SocketAddress"
        ).implementation = function (type, addr) {
            console.log("[!] java.net.Proxy is used ->", type.toString());
            return this.$init(type, addr);
        };
    } catch (e) {}

    // ---------- System proxy check ----------
    try {
        var System = Java.use("java.lang.System");
        System.getProperty.overload("java.lang.String").implementation = function (key) {
            if (key.indexOf("proxy") !== -1) {
                console.log("[!] System.getProperty proxy check:", key);
            }
            return this.getProperty(key);
        };
    } catch (e) {}

    // ---------- TrustManager ----------
    try {
        var X509TrustManager = Java.use("javax.net.ssl.X509TrustManager");
        console.log("[+] X509TrustManager present (Java TLS exists)");
    } catch (e) {
        console.log("[-] No Java TrustManager (likely Native TLS)");
    }
});

// ================================
// 2. Native socket 层探测
// ================================
function ntohs(n) {
    return ((n & 0xff) << 8) | ((n >> 8) & 0xff);
}

Interceptor.attach(
    Module.findExportByName(null, "connect"),
    {
        onEnter: function (args) {
            try {
                var sockaddr = args[1];
                var family = Memory.readU16(sockaddr);

                if (family === 2) { // AF_INET
                    var port = ntohs(Memory.readU16(sockaddr.add(2)));
                    var ip = [
                        Memory.readU8(sockaddr.add(4)),
                        Memory.readU8(sockaddr.add(5)),
                        Memory.readU8(sockaddr.add(6)),
                        Memory.readU8(sockaddr.add(7))
                    ].join(".");

                    console.log("[!] Native connect ->", ip + ":" + port);
                }
            } catch (e) {}
        }
    }
);

// ================================
// 3. Native TLS 探测（是否使用 libssl）
// ================================
var sslFuncs = [
    "SSL_new",
    "SSL_connect",
    "SSL_read",
    "SSL_write",
    "SSL_get_verify_result"
];

sslFuncs.forEach(function (name) {
    var addr = Module.findExportByName(null, name);
    if (addr) {
        console.log("[+] libssl function found:", name);
        Interceptor.attach(addr, {
            onEnter: function () {
                console.log("[!] libssl call:", name);
            }
        });
    }
});

// ================================
// 4. 常见证书 Pinning 特征探测
// ================================
Java.perform(function () {
    var pinningClasses = [
        "okhttp3.CertificatePinner",
        "com.android.org.conscrypt.TrustManagerImpl",
        "org.apache.harmony.xnet.provider.jsse.OpenSSLSocketImpl"
    ];

    pinningClasses.forEach(function (cls) {
        try {
            Java.use(cls);
            console.log("[!] Potential pinning class detected:", cls);
        } catch (e) {}
    });
});

console.log("==== [Probe] Script loaded ====");
