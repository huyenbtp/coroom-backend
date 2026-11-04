import 'dotenv/config'
import { NestFactory } from '@nestjs/core';
import {
  MicroserviceOptions,
  Transport,
} from '@nestjs/microservices';
import { join } from 'path';
import { AppModule } from './app.module.js';
import { ValidationPipe } from '@nestjs/common';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  app.enableShutdownHooks();

  app.connectMicroservice<MicroserviceOptions>({
    transport: Transport.GRPC,
    options: {
      package: 'user',
      protoPath: join(
        process.cwd(),
        '../proto/user.proto',
      ),
      url: '0.0.0.0:50052',
    },
  });

  await app.startAllMicroservices();

  await app.listen(process.env.PORT ?? 3003);

  console.log('User HTTP Service is running on: http://localhost:3003');
  console.log('User gRPC Service is running on: localhost:50052');
}
await bootstrap();
