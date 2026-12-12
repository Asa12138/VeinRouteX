import process from 'node:process';
import { buildApp } from './app';

const app = buildApp();
try {
  const address = await app.listen({ port: Number(process.env.PORT || 3001), host: '0.0.0.0' });
  console.log('VeinRouteX API listening at', address);
} catch (error) {
  console.error(error);
  process.exitCode = 1;
}
