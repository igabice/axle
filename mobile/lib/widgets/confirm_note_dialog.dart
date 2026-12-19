import 'package:flutter/material.dart';

/// Asks the user to confirm an action and to add an optional note.
///
/// Returns null when the user cancels. Returns the trimmed note (possibly an
/// empty string) when the user confirms.
Future<String?> showConfirmNoteDialog(
  BuildContext context, {
  required String title,
  required String message,
  required String confirmLabel,
  String noteLabel = 'Comment (optional)',
  String? noteHint,
}) {
  return showDialog<String>(
    context: context,
    builder: (context) => _ConfirmNoteDialog(
      title: title,
      message: message,
      confirmLabel: confirmLabel,
      noteLabel: noteLabel,
      noteHint: noteHint,
    ),
  );
}

class _ConfirmNoteDialog extends StatefulWidget {
  const _ConfirmNoteDialog({
    required this.title,
    required this.message,
    required this.confirmLabel,
    required this.noteLabel,
    this.noteHint,
  });

  final String title;
  final String message;
  final String confirmLabel;
  final String noteLabel;
  final String? noteHint;

  @override
  State<_ConfirmNoteDialog> createState() => _ConfirmNoteDialogState();
}

class _ConfirmNoteDialogState extends State<_ConfirmNoteDialog> {
  final TextEditingController _note = TextEditingController();

  @override
  void dispose() {
    _note.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      title: Text(widget.title),
      content: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            Text(widget.message),
            const SizedBox(height: 12),
            TextField(
              controller: _note,
              maxLength: 500,
              maxLines: 3,
              minLines: 1,
              decoration: InputDecoration(
                labelText: widget.noteLabel,
                hintText: widget.noteHint,
              ),
            ),
          ],
        ),
      ),
      actions: <Widget>[
        TextButton(
          onPressed: () => Navigator.pop(context),
          child: const Text('Cancel'),
        ),
        FilledButton(
          onPressed: () => Navigator.pop(context, _note.text.trim()),
          child: Text(widget.confirmLabel),
        ),
      ],
    );
  }
}
