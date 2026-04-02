import sql from 'mssql';
import dotenv from 'dotenv';

dotenv.config();

// Azure SQL Database always requires encryption — not optional
const config: sql.config = {
  server: process.env.DB_SERVER || '',
  database: process.env.DB_NAME || '',
  user: process.env.DB_USER || '',
  password: process.env.DB_PASSWORD || '',
  port: parseInt(process.env.DB_PORT || '1433'),
  options: {
    encrypt: true,                          // Mandatory for Azure SQL
    trustServerCertificate: false,          // Never trust self-signed in production
    connectTimeout: 30000,
    requestTimeout: 30000,
    enableArithAbort: true,
  },
  pool: {
    max: 10,
    min: 0,
    idleTimeoutMillis: 30000,
    acquireTimeoutMillis: 30000,
  },
};

class Database {
  private static instance: Database;
  private pool: sql.ConnectionPool | null = null;

  private constructor() {}

  public static getInstance(): Database {
    if (!Database.instance) {
      Database.instance = new Database();
    }
    return Database.instance;
  }

  public async connect(): Promise<void> {
    try {
      this.pool = new sql.ConnectionPool(config);
      await this.pool.connect();
      console.log('Connected to Azure SQL Database');
    } catch (error) {
      console.error('Database connection failed:', error);
      throw error;
    }
  }

  public async disconnect(): Promise<void> {
    if (this.pool) {
      await this.pool.close();
      this.pool = null;
      console.log('Disconnected from Azure SQL Database');
    }
  }

  public getPool(): sql.ConnectionPool {
    if (!this.pool) {
      throw new Error('Database not connected. Call connect() first.');
    }
    return this.pool;
  }

  public async executeQuery(query: string, params?: any[]): Promise<sql.IResult<any>> {
    const pool = this.getPool();
    const request = pool.request();
    
    if (params) {
      params.forEach((param, index) => {
        request.input(`param${index}`, param);
      });
    }
    
    return await request.query(query);
  }

  public async executeStoredProcedure(procedureName: string, params?: any): Promise<sql.IResult<any>> {
    const pool = this.getPool();
    const request = pool.request();
    
    if (params) {
      Object.keys(params).forEach(key => {
        request.input(key, params[key]);
      });
    }
    
    return await request.execute(procedureName);
  }
}

export default Database;
