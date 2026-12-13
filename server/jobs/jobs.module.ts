import { Global, Module } from '@nestjs/common';
import { JobWorkerService } from './job-worker.service.js';

@Global()
@Module({
  providers: [JobWorkerService],
  exports: [JobWorkerService],
})
export class JobsModule {}
