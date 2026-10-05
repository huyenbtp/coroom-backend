import {
  BadRequestException,
  Injectable,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import * as bcrypt from 'bcrypt';

@Injectable()
export class VerificationService {
  constructor(
    private readonly prisma: PrismaService,
  ) {}

  generateOtp() {
    const otp = Math.floor(100000 + Math.random() * 900000);

    return otp.toString();
  }

  async createVerificationCode(email: string, type: string) {
    const otp = this.generateOtp();

    const codeHash = await bcrypt.hash(otp, 10);

    // hết hạn sau 5 phút
    const expiresAt = new Date(
      Date.now() + 5 * 60 * 1000,
    );

    // Invalidate old verification codes
    await this.prisma.verificationCode.deleteMany({
      where: {
        email,
        type,
      },
    });

    await this.prisma.verificationCode.create({
      data: {
        email,
        codeHash,
        type,
        expiresAt,
      },
    });

    return otp;
  }

  async verifyCode(email: string, otp: string) {
    const verificationCode =
      await this.prisma.verificationCode.findFirst({
        where: {
          email,
          type: 'EMAIL_VERIFICATION',
        },
        orderBy: {
          createdAt: 'desc',
        },
      });

    if (!verificationCode) {
      throw new BadRequestException(
        'Verification code not found',
      );
    }

    if (verificationCode.expiresAt < new Date()) {
      await this.prisma.verificationCode.delete({
        where: {
          id: verificationCode.id,
        },
      });

      throw new BadRequestException(
        'Verification code has expired',
      );
    }

    if (verificationCode.attemptCount >= 5) {
      await this.prisma.verificationCode.delete({
        where: {
          id: verificationCode.id,
        },
      });

      throw new BadRequestException(
        'Too many verification attempts',
      );
    }

    const isValid = await bcrypt.compare(
      otp,
      verificationCode.codeHash,
    );

    if (!isValid) {
      await this.prisma.verificationCode.update({
        where: {
          id: verificationCode.id,
        },
        data: {
          attemptCount: {
            increment: 1,
          },
        },
      });

      throw new BadRequestException(
        'Invalid verification code',
      );
    }

    await this.prisma.verificationCode.delete({
      where: {
        id: verificationCode.id,
      },
    });

    return true;
  }
}