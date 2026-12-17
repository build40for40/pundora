import 'package:flutter/material.dart';

import 'api.dart';
import 'clock.dart';
import 'config.dart';
import 'debug_panel.dart';

void main() {
  runApp(
    PundoraApp(
      api: Api(base: apiBase),
      clock: Clock(),
    ),
  );
}

class PundoraApp extends StatelessWidget {
  const PundoraApp({super.key, required this.api, required this.clock});

  final Api api;
  final Clock clock;

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Pundora',
      debugShowCheckedModeBanner: false,
      home: GreetingScreen(api: api, clock: clock),
    );
  }
}

class GreetingScreen extends StatefulWidget {
  const GreetingScreen({super.key, required this.api, required this.clock});

  final Api api;
  final Clock clock;

  @override
  State<GreetingScreen> createState() => _GreetingScreenState();
}

class _GreetingScreenState extends State<GreetingScreen> {
  late Future<String> _greeting;

  @override
  void initState() {
    super.initState();
    _greeting = widget.api.greeting();
  }

  void _retry() {
    setState(() {
      _greeting = widget.api.greeting();
    });
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(actions: [DebugButton(clock: widget.clock)]),
      body: SafeArea(
        child: Column(
          children: [
            TestClockBanner(clock: widget.clock),
            Expanded(
              child: Center(
                child: Padding(
                  padding: const EdgeInsets.all(24),
                  child: FutureBuilder(future: _greeting, builder: _show),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _show(BuildContext context, AsyncSnapshot<String> snapshot) {
    if (snapshot.connectionState != ConnectionState.done) {
      return const CircularProgressIndicator();
    }
    if (snapshot.hasError) {
      return Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          const Text("Couldn't reach the Worker."),
          const SizedBox(height: 16),
          FilledButton(onPressed: _retry, child: const Text('Try again')),
        ],
      );
    }
    return Text(
      snapshot.requireData,
      style: Theme.of(context).textTheme.headlineMedium,
      textAlign: TextAlign.center,
    );
  }
}
