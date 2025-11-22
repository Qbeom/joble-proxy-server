import { database } from './database/database';
import { ApiServer } from './servers/apiServer';
import { HttpProxyServer } from './servers/httpProxyServer';
import { config } from './config/config';

async function main() {
  try {
    console.log('=== Starting Proxy Server System ===\n');
    
    // 데이터베이스 연결
    console.log('1. Connecting to database...');
    await database.connect();
    await database.initialize();
    console.log('   Database connected and initialized\n');
    
    // API 서버 시작
    console.log('2. Starting API Server...');
    const apiServer = new ApiServer();
    await apiServer.start();
    console.log('   API Server started\n');
    
    // HTTP 프록시 서버들 시작
    console.log('3. Starting HTTP Proxy Servers...');
    const httpProxyServer = new HttpProxyServer();
    await httpProxyServer.start();
    console.log('   All HTTP Proxy Servers started\n');
    
    console.log('=== System Ready ===');
    console.log(`API Server: http://${config.server.mainIp}:${config.server.apiPort}`);
    console.log(`Proxy Count: ${config.proxy.ipList.length}`);
    console.log(`Proxy Ports: ${config.server.proxyStartPort} - ${config.server.proxyStartPort + config.proxy.ipList.length - 1}`);
    console.log(`Allowed IPs: ${config.security.allowedIps.join(', ')}`);
    
    // Graceful shutdown
    process.on('SIGINT', async () => {
      console.log('\n\nShutting down gracefully...');
      httpProxyServer.stop();
      await database.close();
      process.exit(0);
    });
    
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
}

main();
