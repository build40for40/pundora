import 'package:flutter/material.dart';

import 'api.dart';
import 'clock.dart';
import 'config.dart';
import 'controller.dart';
import 'screens.dart';
import 'services.dart';
import 'tokens.dart';
import 'wraps_store.dart';

void main() {
  // The Android intake channel needs the binding before runApp.
  WidgetsFlutterBinding.ensureInitialized();
  runApp(
    PundoraApp(
      controller: AppController(
        api: Api(base: apiBase),
        platform: AndroidPlatform(),
        store: WrapsStore(),
        clock: Clock(),
      ),
    ),
  );
}

class PundoraApp extends StatefulWidget {
  const PundoraApp({super.key, required this.controller});
  final AppController controller;

  @override
  State<PundoraApp> createState() => _PundoraAppState();
}

class _PundoraAppState extends State<PundoraApp> {
  @override
  void initState() {
    super.initState();
    widget.controller.start();
  }

  @override
  Widget build(BuildContext context) => MaterialApp(
    title: 'Wrapsody',
    debugShowCheckedModeBanner: false,
    theme: Brand.theme(),
    home: HomeScreen(c: widget.controller),
  );
}
