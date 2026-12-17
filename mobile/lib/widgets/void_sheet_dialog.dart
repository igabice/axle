import 'package:flutter/material.dart';

import '../core/theme/app_theme.dart';

Future<String?> showVoidSheetDialog(
  BuildContext context, {
  required String title,
}) {
  return showDialog<String>(
    context: context,
    builder: (context) => _VoidSheetDialog(title: title),
  );
}

class _VoidSheetDialog extends StatefulWidget {
  const _VoidSheetDialog({required this.title});

  final String title;

  @override
  State<_VoidSheetDialog> createState() => _VoidSheetDialogState();
}

class _VoidSheetDialogState extends State<_VoidSheetDialog> {
  final TextEditingController _reason = TextEditingController();
  String? _error;

  @override
  void dispose() {
    _reason.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      title: Text(widget.title),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          const Text(
            'Give a reason. The sheet stays in the record with the status void, '
            'and the reason is kept in the audit trail.',
          ),
          const SizedBox(height: 12),
          TextField(
            controller: _reason,
            autofocus: true,
            maxLength: 500,
            decoration: InputDecoration(labelText: 'Reason', errorText: _error),
            onSubmitted: (_) => _confirm(),
          ),
        ],
      ),
      actions: <Widget>[
        TextButton(
          onPressed: () => Navigator.pop(context),
          child: const Text('Cancel'),
        ),
        FilledButton(
          style: FilledButton.styleFrom(
            backgroundColor: failColor,
            minimumSize: const Size(96, 44),
          ),
          onPressed: _confirm,
          child: const Text('Void sheet'),
        ),
      ],
    );
  }

  void _confirm() {
    final reason = _reason.text.trim();
    if (reason.isEmpty) {
      setState(() => _error = 'reason is required');
      return;
    }
    Navigator.pop(context, reason);
  }
}
