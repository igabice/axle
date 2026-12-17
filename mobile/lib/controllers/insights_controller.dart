import 'dart:async';

import 'package:get/get.dart';

import '../core/api/api_client.dart';
import '../data/models/insights.dart';

class InsightsController extends GetxController {
  InsightsController({ApiClient? api}) : _api = api ?? Get.find<ApiClient>();

  final ApiClient _api;

  final RxString granularity = RxString('day');
  final Rx<InsightsData?> data = Rx<InsightsData?>(null);
  final RxBool loading = false.obs;
  final RxnString error = RxnString();

  @override
  void onInit() {
    super.onInit();
    unawaited(reload());
  }

  void setGranularity(String value) {
    if (granularity.value == value) return;
    granularity.value = value;
    unawaited(reload());
  }

  Future<void> reload() async {
    loading.value = true;
    error.value = null;
    try {
      final json = await _api.insights(granularity.value);
      data.value = InsightsData.fromJson(json);
    } on ApiException catch (exception) {
      error.value = exception.message;
    } on NetworkException catch (exception) {
      error.value = exception.message;
    } finally {
      loading.value = false;
    }
  }
}
