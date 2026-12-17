const int passwordMinLength = 10;
const String passwordLengthMessage =
    'Choose a password of at least 10 characters.';
const String passwordMismatchMessage = 'The two passwords do not match.';

final RegExp pinPattern = RegExp(r'^\d{4,12}$');

bool isValidPin(String value) => pinPattern.hasMatch(value);

String? passwordError(String password, String confirm) {
  if (password.length < passwordMinLength) return passwordLengthMessage;
  if (password != confirm) return passwordMismatchMessage;
  return null;
}

final RegExp emailPattern = RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]{2,}$');
