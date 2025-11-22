import { database } from '../database/database';
import { ProxyModel } from '../models/proxyModel';
import { config, getProxyIpList } from '../config/config';

async function initDatabase() {
  try {
    console.log('=== Database Initialization Started ===\n');
    
    console.log('1. Connecting to database...');
    await database.connect();
    
    console.log('2. Initializing database schema...');
    await database.initialize();
    
    const proxyModel = new ProxyModel();
    const proxyIps = getProxyIpList();
    
    console.log(`\n3. Found ${proxyIps.length} proxy IPs to initialize`);
    console.log(`   Port Range: ${config.server.proxyStartPort} - ${config.server.proxyStartPort + proxyIps.length - 1}\n`);
    
    let insertCount = 0;
    let skipCount = 0;
    
    for (let i = 0; i < proxyIps.length; i++) {
      const ip = proxyIps[i];
      const port = config.server.proxyStartPort + i;
      
      const exists = await proxyModel.exists(ip, port);
      
      if (!exists) {
        await proxyModel.create(ip, port);
        console.log(`   ✓ Created: ${ip}:${port}`);
        insertCount++;
      } else {
        console.log(`   - Already exists: ${ip}:${port}`);
        skipCount++;
      }
    }
    
    console.log('\n=== Database Initialization Complete ===');
    console.log(`✓ Inserted: ${insertCount} proxies`);
    console.log(`- Skipped: ${skipCount} proxies (already exist)`);
    
    const allProxies = await proxyModel.getAll();
    console.log(`\n📊 Total proxies in database: ${allProxies.length}`);
    
    await database.close();
    console.log('\n✓ Database connection closed');
    
  } catch (error) {
    console.error('\n❌ Error initializing database:', error);
    process.exit(1);
  }
}

// 스크립트 실행
initDatabase();
