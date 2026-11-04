import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { RegisterDto } from './dto/register.dto.js';
import { UserGrpcClient } from '../grpc/user.grpc.client.js';
import { VerificationService } from '../verification/verification.service.js';
import { VerifyEmailDto } from './dto/verify-email.dto.js';
import { LoginDto } from './dto/login.dto.js';
import { JwtTokenService } from '../jwt/jwt.service.js';

@Injectable()
export class AuthService {
  constructor(
    private readonly userGrpcClient: UserGrpcClient,
    private readonly verificationService: VerificationService,
    private readonly jwtTokenService: JwtTokenService,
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
        });

      const otp =
        await this.verificationService
          .createVerificationCode(user.email, 'EMAIL_VERIFICATION');

      // TODO: send email
      console.log(
        `Verification OTP for ${user.email}: ${otp}`,
      );

      return {
        message: 'Register successful. Please check your email to verify.',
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

  async verifyEmail(dto: VerifyEmailDto) {
    const user =
      await this.userGrpcClient.getUserByEmail({
        email: dto.email,
      });

    if (user.isVerified) {
      throw new BadRequestException(
        'Email is already verified',
      );
    }

    await this.verificationService.verifyCode(
      dto.email,
      dto.otp,
    );

    await this.userGrpcClient.verifyUser(user.id);

    return {
      message: 'Email verified successfully',
    };
  }

  async login(dto: LoginDto) {
    const {
      email,
      password,
    } = dto;

    let user;

    try {
      user = await this.userGrpcClient.loginUser(email);
    } catch (error) {
      throw new UnauthorizedException(
        'Invalid email or password',
      );
    }

    const isPasswordValid =
      await bcrypt.compare(
        password,
        user.passwordHash,
      );

    if (!isPasswordValid) {
      throw new UnauthorizedException(
        'Invalid email or password',
      );
    }

    if (!user.isVerified) {
      throw new BadRequestException(
        'Please verify your email before logging in',
      );
    }

    const tokenPayload = {
      sub: user.id,
      role: user.role,
    };

    const accessToken =
      await this.jwtTokenService.generateAccessToken(tokenPayload);

    const refreshToken =
      await this.jwtTokenService.generateRefreshToken(tokenPayload);

    return {
      message: 'Login successful',
      accessToken,
      refreshToken,
      user: {
        id: user.id,
        role: user.role,
      },
    };
  }

  async refresh(refreshToken: string) {
    const payload =
      await this.jwtTokenService.verifyRefreshToken(
        refreshToken,
      );

    const newPayload = {
      sub: payload.sub,
      role: payload.role,
    };

    const accessToken =
      await this.jwtTokenService.generateAccessToken(
        newPayload,
      );


    const newRefreshToken =
      await this.jwtTokenService.generateRefreshToken(
        newPayload,
      );

    return {
      accessToken,
      refreshToken: newRefreshToken,
    };
  }
}