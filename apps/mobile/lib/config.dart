/// Where the app finds the api Worker. Production by default; point it at
/// `pnpm dev` in `workers/api` with `--dart-define=API_BASE=http://<host>:8787/api/v1`.
final apiBase = Uri.parse(
  const String.fromEnvironment(
    'API_BASE',
    defaultValue: 'https://wrapsody.lol/api/v1',
  ),
);
