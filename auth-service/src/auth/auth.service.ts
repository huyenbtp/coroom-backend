import {
  ConflictException,
  Injectable,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { RegisterDto } from './dto/register.dto.js';
import { UserGrpcClient } from '../grpc/user.grpc.client.js';

@Injectable()
export class AuthService {
  constructor(
    private readonly userGrpcClient: UserGrpcClient,
  ) { }

  async register(registerDto: RegisterDto): Promise<any> {
    const {
      email,
      password,
      fullName,
      phone,
      role,
    } = registerDto;

    const passwordHash = await bcrypt.hash(password, 10);

    try {
      const user =
        await this.userGrpcClient.registerUser({
          email,
          passwordHash,
          fullName,
          phone,
          role,
          avatarUrl: '',
        });

      return {
        message: 'Register successful',
        user,
      };
    } catch (error: any) {
      if (
        error.code === 6 ||
        error.details?.includes('Email already exists')
      ) {
        throw new ConflictException(
          'Email already exists',
        );
      }

      throw error;
    }
  }
}