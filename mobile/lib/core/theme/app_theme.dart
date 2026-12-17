import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:google_fonts/google_fonts.dart';

/// Ronsco brand colours, taken from ronsco.com.
const Color brandYellow = Color(0xFFFFB200);
const Color brandCharcoal = Color(0xFF262626);
const Color brandGrey = Color(0xFF828282);
const Color brandLightGrey = Color(0xFFF2F2F2);
const Color brandBorder = Color(0xFFD8D8D8);
const Color brandInfoBackground = Color(0xFFFDF0D5);
const Color brandInfoText = Color(0xFF6F4400);

/// Shop-floor legibility: high contrast, big targets, tabular numbers.
ThemeData buildTheme() {
  final scheme =
      ColorScheme.fromSeed(
        seedColor: brandYellow,
        brightness: Brightness.light,
      ).copyWith(
        primary: brandCharcoal,
        onPrimary: Colors.white,
        primaryContainer: brandCharcoal,
        onPrimaryContainer: Colors.white,
        secondary: brandYellow,
        onSecondary: brandCharcoal,
        secondaryContainer: brandYellow,
        onSecondaryContainer: brandCharcoal,
        tertiary: brandYellow,
        onTertiary: brandCharcoal,
        surface: Colors.white,
        onSurface: brandCharcoal,
        onSurfaceVariant: brandGrey,
        outline: brandGrey,
        outlineVariant: brandBorder,
      );

  final base = ThemeData(
    useMaterial3: true,
    colorScheme: scheme,
    scaffoldBackgroundColor: brandLightGrey,
  );

  final textTheme = GoogleFonts.interTextTheme(base.textTheme).copyWith(
    titleLarge: GoogleFonts.inter(
      textStyle: base.textTheme.titleLarge,
      fontWeight: FontWeight.w700,
    ),
    titleMedium: GoogleFonts.inter(
      textStyle: base.textTheme.titleMedium,
      fontWeight: FontWeight.w700,
    ),
    titleSmall: GoogleFonts.inter(
      textStyle: base.textTheme.titleSmall,
      fontWeight: FontWeight.w700,
    ),
  );

  return base.copyWith(
    textTheme: textTheme,
    appBarTheme: AppBarTheme(
      backgroundColor: brandCharcoal,
      foregroundColor: Colors.white,
      surfaceTintColor: Colors.transparent,
      systemOverlayStyle: SystemUiOverlayStyle.light,
      elevation: 0,
      centerTitle: false,
      titleTextStyle: GoogleFonts.inter(
        color: Colors.white,
        fontSize: 19,
        fontWeight: FontWeight.w600,
      ),
    ),
    cardTheme: const CardThemeData(
      elevation: 0,
      color: Colors.white,
      margin: EdgeInsets.only(bottom: 12),
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.all(Radius.circular(12)),
        side: BorderSide(color: brandBorder),
      ),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        backgroundColor: brandYellow,
        foregroundColor: brandCharcoal,
        disabledBackgroundColor: brandBorder,
        disabledForegroundColor: brandGrey,
        minimumSize: const Size.fromHeight(54),
        textStyle: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
      ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        foregroundColor: brandCharcoal,
        side: const BorderSide(color: brandCharcoal),
        minimumSize: const Size.fromHeight(54),
        textStyle: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
      ),
    ),
    inputDecorationTheme: const InputDecorationTheme(
      filled: true,
      fillColor: Colors.white,
      isDense: true,
      border: OutlineInputBorder(
        borderRadius: BorderRadius.all(Radius.circular(10)),
        borderSide: BorderSide(color: brandBorder),
      ),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.all(Radius.circular(10)),
        borderSide: BorderSide(color: brandBorder),
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.all(Radius.circular(10)),
        borderSide: BorderSide(color: brandCharcoal, width: 2),
      ),
    ),
    dividerTheme: const DividerThemeData(
      space: 1,
      thickness: 1,
      color: brandBorder,
    ),
    snackBarTheme: SnackBarThemeData(
      behavior: SnackBarBehavior.floating,
      backgroundColor: brandCharcoal,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
    ),
  );
}

const Color passColor = Color(0xFF1B7F3B);
const Color failColor = Color(0xFFB3261E);
const Color fullCheckColor = brandCharcoal;
