class BarcodeField {
  const BarcodeField({required this.tag, required this.value});

  final String tag;
  final String value;
}

/// A scanned axle barcode. The scanner returns an XML-like string such as
/// `<AXLE><COMPANYCODE>C481</COMPANYCODE><IDNUMBER>202231557</IDNUMBER>...</AXLE>`.
class ScannedBarcode {
  const ScannedBarcode({
    required this.raw,
    required this.fields,
    this.companyCode,
    this.idNumber,
  });

  factory ScannedBarcode.parse(String raw) {
    final matches = RegExp(r'<([A-Za-z0-9_]+)>([^<]*)</\1>').allMatches(raw);
    final fields = <BarcodeField>[];
    for (final match in matches) {
      final tag = match.group(1)!;
      final value = _decodeEntities(match.group(2) ?? '').trim();
      fields.add(BarcodeField(tag: tag, value: value));
    }

    String? valueOf(String tag) {
      for (final field in fields) {
        if (field.tag.toUpperCase() == tag && field.value.isNotEmpty) {
          return field.value;
        }
      }
      return null;
    }

    return ScannedBarcode(
      raw: raw,
      fields: List<BarcodeField>.unmodifiable(fields),
      companyCode: valueOf('COMPANYCODE'),
      idNumber: valueOf('IDNUMBER'),
    );
  }

  final String raw;
  final List<BarcodeField> fields;
  final String? companyCode;
  final String? idNumber;

  bool get isStructured => fields.isNotEmpty;

  /// `COMPANYCODE` and `IDNUMBER` joined by one space, e.g. `C481 202231557`.
  String? get serial {
    final company = companyCode;
    final id = idNumber;
    if (company == null || id == null) return null;
    return '$company $id';
  }

  /// The serial to send to the API. Plain barcodes fall back to the scanned
  /// text, as before.
  static String? serialFrom(String raw) {
    final text = raw.trim();
    if (text.isEmpty) return null;
    final parsed = ScannedBarcode.parse(text);
    return parsed.serial ?? text.toUpperCase();
  }
}

String _decodeEntities(String value) {
  return value
      .replaceAll('&lt;', '<')
      .replaceAll('&gt;', '>')
      .replaceAll('&quot;', '"')
      .replaceAll('&apos;', "'")
      .replaceAll('&amp;', '&');
}
