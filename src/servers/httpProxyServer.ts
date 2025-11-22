import http from 'http';
import net from 'net';
import httpProxy from 'http-proxy';
import { config } from '../config/config';

export class HttpProxyServer {
  private servers: Map<number, http.Server> = new Map();
  private proxyMap: Map<number, string> = new Map();

  constructor() {
    this.initializeProxyMapping();
  }

  private initializeProxyMapping(): void {
    const proxyIps = config.proxy.ipList;
    
    proxyIps.forEach((ip, index) => {
      const port = config.server.proxyStartPort + index;
      this.proxyMap.set(port, ip);
    });

    console.log(`Initialized ${this.proxyMap.size} proxy mappings`);
  }

  private createProxyServer(port: number, outboundIp: string): http.Server {
    const proxy = httpProxy.createProxyServer({});

    const server = http.createServer((req, res) => {
      // 클라이언트 IP 확인
      const clientIp = req.socket.remoteAddress?.replace(/^::ffff:/, '') || '';
      
      const isAllowed = config.security.allowedIps.some(allowedIp => 
        clientIp === allowedIp
      );

      if (!isAllowed) {
        console.log(`Proxy port ${port}: Blocked request from ${clientIp}`);
        res.writeHead(403, { 'Content-Type': 'text/plain' });
        res.end('Forbidden');
        return;
      }

      // 타겟 URL 확인
      if (!req.url || !req.url.startsWith('http')) {
        res.writeHead(400, { 'Content-Type': 'text/plain' });
        res.end('Bad Request: Invalid URL');
        return;
      }

      // HTTP 프록시 요청
      proxy.web(req, res, {
        target: req.url,
        changeOrigin: true,
        localAddress: outboundIp,
      }, (error: Error) => {
        console.error(`Proxy error on port ${port}:`, error.message);
        if (!res.headersSent) {
          res.writeHead(502, { 'Content-Type': 'text/plain' });
          res.end('Bad Gateway');
        }
      });
    });

    // HTTPS 터널링 지원 (CONNECT 메서드)
    server.on('connect', (req, clientSocket, head) => {
      // net.Socket으로 타입 캐스팅
      const socket = clientSocket as net.Socket;
      const clientIp = socket.remoteAddress?.replace(/^::ffff:/, '') || '';
      
      const isAllowed = config.security.allowedIps.some(allowedIp => 
        clientIp === allowedIp
      );

      if (!isAllowed) {
        console.log(`Proxy port ${port}: Blocked CONNECT from ${clientIp}`);
        socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
        socket.end();
        return;
      }

      const { hostname, port: targetPort } = new URL(`http://${req.url}`);
      
      console.log(`CONNECT request to ${hostname}:${targetPort} via ${outboundIp}`);

      // 타겟 서버에 연결 (outbound IP 바인딩)
      const serverSocket = net.connect({
        host: hostname,
        port: parseInt(targetPort),
        localAddress: outboundIp,
      }, () => {
        socket.write('HTTP/1.1 200 Connection Established\r\n\r\n');
        serverSocket.write(head);
        serverSocket.pipe(socket);
        socket.pipe(serverSocket);
      });

      serverSocket.on('error', (err: Error) => {
        console.error(`CONNECT error on port ${port}:`, err.message);
        socket.end();
      });

      socket.on('error', (err: Error) => {
        console.error(`Client socket error on port ${port}:`, err.message);
        serverSocket.end();
      });
    });

    proxy.on('error', (err: Error) => {
      console.error(`Proxy server error on port ${port}:`, err);
    });

    return server;
  }

  async start(): Promise<void> {
    const promises: Promise<void>[] = [];

    this.proxyMap.forEach((outboundIp, port) => {
      const server = this.createProxyServer(port, outboundIp);
      this.servers.set(port, server);

      const promise = new Promise<void>((resolve, reject) => {
        server.listen(port, config.server.mainIp, () => {
          console.log(`HTTP/HTTPS Proxy Server on port ${port} -> outbound IP: ${outboundIp}`);
          resolve();
        });

        server.on('error', (err: Error) => {
          console.error(`Failed to start proxy server on port ${port}:`, err);
          reject(err);
        });
      });

      promises.push(promise);
    });

    await Promise.all(promises);
    console.log(`All ${this.servers.size} proxy servers started with HTTPS support`);
  }

  stop(): void {
    this.servers.forEach((server, port) => {
      server.close(() => {
        console.log(`Proxy server on port ${port} stopped`);
      });
    });
    this.servers.clear();
  }
}
