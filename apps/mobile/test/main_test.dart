import 'package:flutter_test/flutter_test.dart';
import 'package:pundora/api.dart';
import 'package:pundora/clock.dart';
import 'package:pundora/main.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

Api fakeApi(int status, String body) {
  return Api(
    base: Uri.parse('https://build40for40.com/pundora/api/v1'),
    client: MockClient((request) async {
      expect(request.url.path, '/pundora/api/v1/greeting');
      return http.Response(body, status);
    }),
  );
}

void main() {
  testWidgets('shows what the Worker says', (tester) async {
    await tester.pumpWidget(
      PundoraApp(api: fakeApi(200, '{"message": "Hi"}'), clock: Clock()),
    );
    await tester.pumpAndSettle();

    expect(find.text('Hi'), findsOneWidget);
  });

  testWidgets('offers a retry when the Worker fails', (tester) async {
    await tester.pumpWidget(
      PundoraApp(api: fakeApi(503, '{"error": "x"}'), clock: Clock()),
    );
    await tester.pumpAndSettle();

    expect(find.text('Try again'), findsOneWidget);
  });
}
