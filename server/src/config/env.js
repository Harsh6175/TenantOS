import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT || 5000),
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  mongodbUri: process.env.MONGODB_URI || '',
  jwtAccessSecret:
    process.env.JWT_ACCESS_SECRET || 'tenantos_dev_access_secret_change_in_production',
  jwtRefreshSecret:
    process.env.JWT_REFRESH_SECRET || 'tenantos_dev_refresh_secret_change_in_production',
  dbFilePath:
    process.env.DB_FILE_PATH || path.resolve(__dirname, '../../data/tenantos-db.json'),
};
