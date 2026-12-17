import 'dart:typed_data';

import 'package:share_plus/share_plus.dart';

class ShareService {
  ShareService._();

  static final ShareService instance = ShareService._();

  Future<void> shareApp() async {
    await SharePlus.instance.share(
      ShareParams(
        title: 'Axle Manager',
        subject: 'Axle Manager — axle inspection records',
        text:
            'Axle Manager holds the QAF 7.1-A31 axle inspection records for Ronsco. '
            'Operators scan axle serials and record readings; supervisors and quality '
            'review and sign the sheets.',
      ),
    );
  }

  Future<void> shareRecordPdf({
    required Uint8List bytes,
    required String filename,
    String? text,
  }) async {
    await SharePlus.instance.share(
      ShareParams(
        subject: 'Axle Manager record copy',
        text: text,
        files: <XFile>[XFile.fromData(bytes, mimeType: 'application/pdf')],
        fileNameOverrides: <String>[filename],
      ),
    );
  }

  Future<void> shareText({required String title, required String text}) async {
    await SharePlus.instance.share(ShareParams(title: title, text: text));
  }
}
