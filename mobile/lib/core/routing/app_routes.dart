/// Every named route in the app. Use these constants with `Get.toNamed`,
/// `Get.offNamed` and the `GetPage` table so route names stay in one place.
abstract final class AppRoute {
  static const String sheet = '/sheet';
  static const String scan = '/scan';
  static const String fullCheck = '/full-check';
  static const String followers = '/followers';
  static const String summary = '/summary';
  static const String record = '/record';
  static const String lookup = '/lookup';
  static const String createUser = '/create-user';
  static const String user = '/user';
  static const String changePassword = '/account/password';
  static const String invite = '/invite';
  static const String about = '/about';

  /// The entry screen for a scanned axle.
  static String axleEntry({required bool fullCheck}) =>
      fullCheck ? AppRoute.fullCheck : followers;
}
