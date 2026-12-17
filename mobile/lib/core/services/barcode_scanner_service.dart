import 'package:barcode_scanner/scanbot_barcode_sdk.dart';

class ScannerException implements Exception {
  const ScannerException(this.message);

  final String message;

  @override
  String toString() => message;
}

/// Thin wrapper around the Scanbot barcode scanner.
///
/// The licence key is optional in development: without it the SDK runs for
/// 60 seconds per app session. Pass it with:
/// `--dart-define=SCANBOT_LICENSE_KEY=...`
class BarcodeScannerService {
  BarcodeScannerService._();

  static final BarcodeScannerService instance = BarcodeScannerService._();

  static const String _licenseKey = String.fromEnvironment(
    'SCANBOT_LICENSE_KEY',
  );

  bool _ready = false;
  Future<bool>? _inFlight;
  String? _initializationError;

  /// True when the SDK finished initializing with a valid licence.
  Future<bool> initialize() async {
    if (_ready) return true;
    final inFlight = _inFlight;
    if (inFlight != null) return inFlight;
    final future = _initialize();
    _inFlight = future;
    try {
      final ok = await future;
      _ready = ok;
      return ok;
    } finally {
      _inFlight = null;
    }
  }

  Future<bool> _initialize() async {
    try {
      final config = SdkConfiguration(
        licenseKey: _licenseKey,
        loggingEnabled: false,
      );
      final result = await ScanbotBarcodeSdk.initialize(config);
      if (result is Ok<LicenseInfo>) {
        _initializationError = null;
        return true;
      }
      if (result is Error<LicenseInfo>) {
        _initializationError = result.error.message;
      } else {
        _initializationError = 'The camera scanner did not start.';
      }
      return false;
    } catch (error) {
      _initializationError = '$error';
      return false;
    }
  }

  String get _unavailableMessage {
    final details = _initializationError;
    if (details == null || details.isEmpty) {
      return 'The camera scanner is not available on this device.';
    }
    return 'The camera scanner is not available: $details';
  }

  /// Opens the camera scanner and returns the first barcode text, or null
  /// when the user closes the scanner without scanning.
  Future<String?> scan() async {
    final ready = await initialize();
    if (!ready) throw ScannerException(_unavailableMessage);

    final configuration = BarcodeScannerScreenConfiguration();
    configuration.useCase = SingleScanningMode();
    final result = await ScanbotBarcodeSdk.barcode.startScanner(configuration);
    if (result is Ok<BarcodeScannerUiResult>) {
      final items = result.value.items;
      if (items.isEmpty) return null;
      return items.first.barcode.text.trim();
    }
    if (result is Error<BarcodeScannerUiResult>) {
      final message = result.error.message;
      throw ScannerException(
        message.isEmpty ? 'The camera scanner failed.' : message,
      );
    }
    // Cancel: the user closed the scanner.
    return null;
  }
}
