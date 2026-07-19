import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PutObjectCommand, DeleteObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { randomUUID } from 'node:crypto';
import { extname } from 'node:path';

export interface UploadInput {
  buffer: Buffer;
  mimeType: string;
  originalName: string;
  keyPrefix: string;
}

export interface UploadResult {
  key: string;
  url: string;
  sizeBytes: number;
  mimeType: string;
}

@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);
  private readonly client: S3Client;
  private readonly bucket: string;
  private readonly publicEndpoint: string;

  constructor(private readonly config: ConfigService) {
    const endpoint = config.getOrThrow<string>('S3_ENDPOINT');
    this.client = new S3Client({
      region: config.get<string>('S3_REGION', 'us-east-1'),
      endpoint,
      forcePathStyle: config.get<string>('S3_FORCE_PATH_STYLE') !== 'false',
      credentials: {
        accessKeyId: config.getOrThrow<string>('S3_ACCESS_KEY_ID'),
        secretAccessKey: config.getOrThrow<string>('S3_SECRET_ACCESS_KEY'),
      },
    });
    this.bucket = config.getOrThrow<string>('S3_BUCKET');
    this.publicEndpoint = endpoint.replace(/\/$/, '');
  }

  async upload(input: UploadInput): Promise<UploadResult> {
    const ext = extname(input.originalName) || '';
    const key = `${input.keyPrefix.replace(/^\/|\/$/g, '')}/${randomUUID()}${ext}`;
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: input.buffer,
        ContentType: input.mimeType,
        ACL: 'private',
      }),
    );
    return {
      key,
      url: `${this.publicEndpoint}/${this.bucket}/${key}`,
      sizeBytes: input.buffer.length,
      mimeType: input.mimeType,
    };
  }

  async delete(key: string): Promise<void> {
    await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
  }
}
