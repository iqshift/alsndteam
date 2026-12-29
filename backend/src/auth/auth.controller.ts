import { SuperAdminGuard } from '../common/guards/super-admin.guard';
import { Controller, UseGuards, Post, Body, HttpCode, HttpStatus, Put, Request, UnauthorizedException, Get, Delete, Param, UseInterceptors, UploadedFile } from '@nestjs/common';
import { SkipThrottle, Throttle } from '@nestjs/throttler';
import { AuthService } from './auth.service';
import {
  RegisterRestaurantDto,
  RegisterDriverDto,
  LoginDto,
  SendOtpDto,
  VerifyOtpDto,
  RefreshTokenDto,
  UpdateAdminProfileDto,
  CreateStaffDto,
  UpdateStaffDto,
} from './dto/auth.dto';
import { Public } from '../common/decorators/public.decorator';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { extname } from 'path';

@Controller('auth')
export class AuthController {
  constructor(private authService: AuthService) {}

  @Public()
  @SkipThrottle({ default: true })
  @Post('register/restaurant')
  registerRestaurant(@Body() dto: RegisterRestaurantDto) {
    return this.authService.registerRestaurant(dto);
  }

  @Public()
  @Post('register/upload-logo')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        destination: './uploads',
        filename: (req, file, callback) => {
          const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
          const ext = extname(file.originalname);
          callback(null, `logo-${uniqueSuffix}${ext}`);
        },
      }),
    }),
  )
  uploadLogo(@UploadedFile() file: any) {
    if (!file) {
      return { url: null };
    }
    return { url: `/uploads/${file.filename}` };
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 3600000 } }) // الحد الأقصى 5 محاولات تسجيل سائق لكل ساعة لكل IP
  @Post('register/driver')
  registerDriver(@Body() dto: RegisterDriverDto) {
    return this.authService.registerDriver(dto);
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60000 } }) // ✋ حماية Brute Force: 5 محاولات فقط كل دقيقة لجميع أنواع الدخول
  @Post('login')
  @HttpCode(HttpStatus.OK)
  login(@Body() dto: LoginDto) {
    return this.authService.login(dto.phone, dto.password, dto.userType);
  }

  @Public()
  @Throttle({ default: { limit: 3, ttl: 60000 } }) // ✋ حماية استنزاف OTP: 3 طلبات فقط كل دقيقة لكل IP
  @Post('otp/send')
  sendOtp(@Body() dto: SendOtpDto) {
    return this.authService.sendOtp(dto.phone);
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60000 } }) // ✋ حماية تخمين كود OTP: 5 محاولات فقط كل دقيقة
  @Post('otp/verify')
  verifyOtp(@Body() dto: VerifyOtpDto) {
    return this.authService.verifyOtpLogin(dto.phone, dto.code, dto.userType);
  }

  @Public()
  @Post('refresh')
  refresh(@Body() dto: RefreshTokenDto) {
    return this.authService.refreshToken(dto.refreshToken);
  }

  @Get('profile')
  getProfile(@Request() req) {
    if (!req.user) {
      throw new UnauthorizedException('يجب تسجيل الدخول');
    }
    return req.user;
  }

  @Put('profile')
  updateProfile(@Request() req, @Body() dto: UpdateAdminProfileDto) {
    if (!req.user || req.user.userType !== 'admin') {
      throw new UnauthorizedException('يجب تسجيل الدخول كمشرف لتعديل الملف الشخصي');
    }
    return this.authService.updateAdminProfile(req.user.id, dto);
  }

  @Get('staff')
  @UseGuards(SuperAdminGuard)
  getAllStaff(@Request() req) {
    if (!req.user || req.user.userType !== 'admin' || req.user.role !== 'admin') {
      throw new UnauthorizedException('هذه الصلاحية للمشرف الرئيسي فقط');
    }
    return this.authService.getAllStaff();
  }

  @Post('staff')
  @UseGuards(SuperAdminGuard)
  createStaff(@Request() req, @Body() dto: CreateStaffDto) {
    if (!req.user || req.user.userType !== 'admin' || req.user.role !== 'admin') {
      throw new UnauthorizedException('هذه الصلاحية للمشرف الرئيسي فقط');
    }
    return this.authService.createStaff(dto);
  }

  @Put('staff/:id')
  @UseGuards(SuperAdminGuard)
  updateStaff(@Request() req, @Param('id') id: string, @Body() dto: UpdateStaffDto) {
    if (!req.user || req.user.userType !== 'admin' || req.user.role !== 'admin') {
      throw new UnauthorizedException('هذه الصلاحية للمشرف الرئيسي فقط');
    }
    return this.authService.updateStaff(id, dto);
  }

  @Delete('staff/:id')
  @UseGuards(SuperAdminGuard)
  deleteStaff(@Request() req, @Param('id') id: string) {
    if (!req.user || req.user.userType !== 'admin' || req.user.role !== 'admin') {
      throw new UnauthorizedException('هذه الصلاحية للمشرف الرئيسي فقط');
    }
    return this.authService.deleteStaff(id);
  }
}
