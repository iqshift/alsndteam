import { Permissions } from '../common/decorators/permissions.decorator';
import { SuperAdminGuard } from '../common/guards/super-admin.guard';
import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Put,
  Body,
  Param,
  UseGuards,
  UseInterceptors,
  UploadedFile,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { join, extname } from 'path';
import { BannersService } from './banners.service';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';

@Controller('banners')
@UseGuards(RolesGuard)
export class BannersController {
  constructor(private readonly bannersService: BannersService) {}

  // ─── Restaurant App Endpoint ───
  @Get('restaurant')
  @Roles('restaurant')
  getBannersForRestaurant(@CurrentUser() user: any) {
    return this.bannersService.getBannersForRestaurant(user.id);
  }

  // ─── Admin Dashboard Endpoints ───
  @Get('admin')
  @Permissions({ resource: 'settings', action: 'read' })
  @Roles('admin')
  getBannersForAdmin(@CurrentUser() user: any) {
    return this.bannersService.getBannersForAdmin(user);
  }

  @Post('admin')
  @Permissions({ resource: 'settings', action: 'create' })
  @Roles('admin')
  createBanner(
    @CurrentUser() user: any,
    @Body()
    body: {
      title?: string;
      imageUrl: string;
      linkUrl?: string;
      governorateId?: string | null;
      governorateIds?: string[] | null;
      isActive?: boolean;
      orderIndex?: number;
    },
  ) {
    return this.bannersService.createBanner(user, body);
  }

  @Patch('admin/:id')
  @Permissions({ resource: 'settings', action: 'update' })
  @Roles('admin')
  updateBanner(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body()
    body: {
      title?: string;
      imageUrl?: string;
      linkUrl?: string;
      governorateId?: string | null;
      governorateIds?: string[] | null;
      isActive?: boolean;
      orderIndex?: number;
    },
  ) {
    return this.bannersService.updateBanner(user, id, body);
  }

  @Delete('admin/:id')
  @Permissions({ resource: 'settings', action: 'delete' })
  @Roles('admin')
  deleteBanner(@CurrentUser() user: any, @Param('id') id: string) {
    return this.bannersService.deleteBanner(user, id);
  }

  @Put('admin/interval')
  @UseGuards(SuperAdminGuard)
  @Roles('admin')
  updateAutoScrollInterval(
    @CurrentUser() user: any,
    @Body() body: { bannerAutoScrollInterval: number },
  ) {
    return this.bannersService.updateAutoScrollInterval(user, body.bannerAutoScrollInterval);
  }

  // ─── Admin Upload Banner Image Endpoint ───
  @Post('admin/upload')
  @Permissions({ resource: 'settings', action: 'create' })
  @Roles('admin')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        destination: join(process.cwd(), 'uploads', 'banners'),
        filename: (req, file, cb) => {
          const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
          const ext = extname(file.originalname);
          cb(null, `banner-${uniqueSuffix}${ext}`);
        },
      }),
      fileFilter: (req, file, cb) => {
        if (file.mimetype.startsWith('image/')) {
          cb(null, true);
        } else {
          cb(new Error('يُسمح فقط برفع الصور'), false);
        }
      },
      limits: { fileSize: 15 * 1024 * 1024 }, // 15MB
    }),
  )
  async uploadBannerImage(@UploadedFile() file: any) {
    if (!file) throw new Error('لم يتم رفع أي صورة');
    const imageUrl = `/uploads/banners/${file.filename}`;
    return { success: true, imageUrl, filename: file.filename };
  }
}
