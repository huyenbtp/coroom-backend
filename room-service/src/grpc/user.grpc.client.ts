import { Injectable, OnModuleInit } from '@nestjs/common';
import {
  Client,
  type ClientGrpc,
  ClientOptions,
  Transport,
} from '@nestjs/microservices';
import { join } from 'path';
import { firstValueFrom, Observable } from 'rxjs';

export interface UserProfileResponse {
  id: string;
  email: string;
  fullName: string;
  phone: string;
  role: string;
  avatarUrl: string;
  isVerified: boolean;
  createdAt: string;
  updatedAt: string;
}

interface UserGrpcService {
  getUserById(data: { id: string }): Observable<UserProfileResponse>;
}

@Injectable()
export class UserGrpcClient implements OnModuleInit {
  private userService: UserGrpcService;

  @Client({
    transport: Transport.GRPC,
    options: {
      package: 'user',
      protoPath: join(process.cwd(), '../proto/user.proto'),
      url: process.env.USER_GRPC_URL ?? 'localhost:50052',
    },
  } as ClientOptions)
  private client: ClientGrpc;

  onModuleInit() {
    this.userService =
      this.client.getService<UserGrpcService>('UserService');
  }

  getUserById(id: string) {
    return firstValueFrom(this.userService.getUserById({ id }));
  }
}
