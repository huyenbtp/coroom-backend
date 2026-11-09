import { Injectable, OnModuleInit } from '@nestjs/common';
import {
  Client,
  type ClientGrpc,
  ClientOptions,
  Transport,
} from '@nestjs/microservices';
import { join } from 'path';
import { firstValueFrom, Observable } from 'rxjs';

interface RegisterUserRequest {
  email: string;
  passwordHash: string;
  fullName?: string;
  phone?: string;
  role: string;
}

interface LoginResponse {
  id: string;
  passwordHash: string;
  fullName: string;
  avatarUrl: string;
  role: string;
  isVerified: boolean;
}

interface UserResponse {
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

interface MessageResponse {
  message: string;
}

interface UserGrpcService {
  registerUser(data: RegisterUserRequest): Observable<UserResponse>;

  getUserByEmail(data: { email: string }): Observable<UserResponse>;

  getUserById(data: { id: string }): Observable<UserResponse>;

  verifyUser(data: { id: string }): Observable<MessageResponse>;

  loginUser(data: { email: string }): Observable<LoginResponse>;
}

@Injectable()
export class UserGrpcClient
  implements OnModuleInit {
  private userService: UserGrpcService;

  @Client({
    transport: Transport.GRPC,
    options: {
      package: 'user',
      protoPath: join(
        process.cwd(),
        '../proto/user.proto',
      ),
      url: 'localhost:50052',
    },
  } as ClientOptions)
  private client: ClientGrpc;

  onModuleInit() {
    this.userService =
      this.client.getService<UserGrpcService>(
        'UserService',
      );
  }

  registerUser(data: RegisterUserRequest) {
    return firstValueFrom(
      this.userService.registerUser(data)
    );
  }

  getUserByEmail(data: { email: string }) {
    return firstValueFrom(
      this.userService.getUserByEmail(data),
    );
  }

  getUserById(data: { id: string }) {
    return firstValueFrom(
      this.userService.getUserById(data)
    );
  }

  verifyUser(id: string) {
    return firstValueFrom(
      this.userService.verifyUser({ id }),
    );
  }

  loginUser(email: string) {
    return firstValueFrom(
      this.userService.loginUser({ email }),
    );
  }
}