import 'dart:async';

import 'package:flutter/material.dart';
import 'package:get/get.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'app.dart';
import 'controllers/auth_controller.dart';
import 'controllers/sheet_controller.dart';
import 'core/api/api_client.dart';
import 'core/services/barcode_scanner_service.dart';
import 'data/services/write_queue.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();

  final prefs = await SharedPreferences.getInstance();
  Get.put<SharedPreferences>(prefs, permanent: true);
  final queue = WriteQueue(prefs);
  final api = ApiClient();

  Get.put<ApiClient>(api, permanent: true);
  Get.put<WriteQueue>(queue, permanent: true);

  final sheet = SheetController(api: api, prefs: prefs, queue: queue);
  Get.put<SheetController>(sheet, permanent: true);

  final auth = AuthController(api: api, prefs: prefs, sheet: sheet);
  Get.put<AuthController>(auth, permanent: true);

  unawaited(auth.bootstrap());
  unawaited(sheet.restore());

  runApp(const AxleManagerApp());
  unawaited(BarcodeScannerService.instance.initialize());
}
