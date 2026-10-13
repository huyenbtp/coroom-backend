import {
  Injectable,
  BadGatewayException,
} from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import type { AxiosRequestConfig } from 'axios';

@Injectable()
export class HttpClientService {
  constructor(
    private readonly httpService: HttpService,
  ) { }

  async get<T>(
    url: string,
    config?: AxiosRequestConfig,
  ): Promise<T> {
    try {
      const response = await firstValueFrom(
        this.httpService.get<T>(url, config),
      );

      return response.data;
    } catch (error: any) {
      throw this.handleError(error);
    }
  }

  async post<T>(
    url: string,
    body?: any,
    headers?: Record<string, string>,
  ): Promise<T> {
    try {
      const response = await firstValueFrom(
        this.httpService.post<T>(
          url,
          body,
          {
            headers,
          },
        ),
      );

      return response.data;
    } catch (error: any) {
      throw this.handleError(error);
    }
  }

  async patch<T>(
    url: string,
    body?: any,
    headers?: Record<string, string>,
  ): Promise<T> {
    try {
      const response = await firstValueFrom(
        this.httpService.patch<T>(
          url,
          body,
          {
            headers,
          },
        ),
      );

      return response.data;
    } catch (error: any) {
      throw this.handleError(error);
    }
  }

  async delete<T>(
    url: string,
    headers?: Record<string, string>,
  ): Promise<T> {
    try {
      const response = await firstValueFrom(
        this.httpService.delete<T>(url, {
          headers,
        }),
      );

      return response.data;
    } catch (error: any) {
      throw this.handleError(error);
    }
  }

  private handleError(error: any): Error {
    if (error.response) {
      const status = error.response.status;
      const message =
        error.response.data?.message ||
        'Service request failed';

      return new BadGatewayException({
        statusCode: status,
        message,
      });
    }

    return new BadGatewayException(
      'Service is unavailable',
    );
  }
}