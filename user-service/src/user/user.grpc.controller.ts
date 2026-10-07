import { Controller } from '@nestjs/common';
import { GrpcMethod, RpcException } from '@nestjs/microservices';
import { UserService } from '../user/user.service.js';

@Controller()
export class UserGrpcController {
  constructor(
    private readonly userService: UserService,
  ) { }

  @GrpcMethod('UserService', 'GetUserByEmail')
  async getUserByEmail(data: { email: string }) {
    try {
      return await this.userService.findByEmail(
        data.email,
      );
    } catch (error: any) {
      if (error?.status === 404) {
        throw new RpcException({
          code: 5,
          message: 'User not found',
        });
      }

      throw error;
    }
  }

  @GrpcMethod('UserService', 'GetUserById')
  async getUserById(data: { id: string }) {
    try {
      return await this.userService.findById(data.id);
    } catch (error: any) {
      if (error?.status === 404) {
        throw new RpcException({
          code: 5,
          message: 'User not found',
        });
      }

      throw error;
    }
  }

  @GrpcMethod('UserService', 'RegisterUser')
  async registerUser(data: {
    email: string;
    passwordHash: string;
    fullName?: string;
    phone?: string;
    role: 'SEEKER' | 'LANDLORD';
  }) {
    try {
      return await this.userService.create({
        email: data.email,
        passwordHash: data.passwordHash,
        fullName: data.fullName || undefined,
        phone: data.phone || undefined,
        role: data.role,
      });
    } catch (error: any) {
      if (error?.status === 409) {
        throw new RpcException({
          code: 6,
          message: 'Email already exists',
        });
      }

      throw error;
    }
  }

  @GrpcMethod('UserService', 'VerifyUser')
  async verifyUser(data: { id: string }) {
    try {
      return await this.userService.verifyUser(data.id);
    } catch (error: any) {
      if (error?.status === 404) {
        throw new RpcException({
          code: 5,
          message: 'User not found',
        });
      }

      throw error;
    }
  }

  @GrpcMethod('UserService', 'LoginUser')
  async loginUser(data: { email: string }) {
    try {
      return await this.userService.getCredentialsByEmail(
        data.email,
      );
    } catch (error: any) {
      if (error?.status === 404) {
        throw new RpcException({
          code: 5,
          message: 'User not found',
        });
      }

      throw error;
    }
  }
}