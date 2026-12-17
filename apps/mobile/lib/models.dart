/// The five dials, 0 to 4.
class Dials {
  const Dials({
    this.appetite = 2,
    this.cheek = 1,
    this.innuendo = 0,
    this.groan = 2,
    this.reach = 2,
  });

  final int appetite, cheek, innuendo, groan, reach;

  static const names = ['Appetite', 'Cheek', 'Innuendo', 'Groan', 'Reach'];

  List<int> get values => [appetite, cheek, innuendo, groan, reach];

  Dials withValue(int index, int v) {
    final x = [...values]..[index] = v;
    return Dials(
      appetite: x[0],
      cheek: x[1],
      innuendo: x[2],
      groan: x[3],
      reach: x[4],
    );
  }

  Map<String, dynamic> toJson() => {
    'appetite': appetite,
    'cheek': cheek,
    'innuendo': innuendo,
    'groan': groan,
    'reach': reach,
  };

  @override
  bool operator ==(Object other) => other is Dials && _eq(other.values, values);
  @override
  int get hashCode => Object.hashAll(values);
}

bool _eq(List<int> a, List<int> b) {
  for (var i = 0; i < a.length; i++) {
    if (a[i] != b[i]) return false;
  }
  return true;
}

/// PRD section 6, the preset table.
const presets = <(String, Dials)>[
  ('Mild', Dials(appetite: 1, cheek: 0, innuendo: 0, groan: 1, reach: 1)),
  ('Medium', Dials(appetite: 2, cheek: 1, innuendo: 0, groan: 2, reach: 2)),
  ('Hot', Dials(appetite: 3, cheek: 2, innuendo: 1, groan: 3, reach: 3)),
  ('Extra hot', Dials(appetite: 4, cheek: 3, innuendo: 2, groan: 3, reach: 4)),
];

String presetName(Dials d) {
  for (final (name, p) in presets) {
    if (p == d) return name;
  }
  return 'Custom';
}

/// A card as the Worker builds it. The app draws it and passes it back
/// unchanged when it publishes.
class RecapCard {
  RecapCard(this.json);
  final Map<String, dynamic> json;

  String get id => json['id'] as String;
  String get kind => json['kind'] as String;
  String get colour => json['colour'] as String;
  String? get image => json['image'] as String?;
  String? get kicker => json['kicker'] as String?;
  String? get title => json['title'] as String?;
  String? get number => json['number'] as String?;
  String? get label => json['label'] as String?;
  String? get punchline => json['punchline'] as String?;
  String get body => json['body'] as String? ?? '';
  List<String> get people =>
      ((json['people'] as List?) ?? const []).cast<String>();
  List<String> get verses =>
      ((json['verses'] as List?) ?? const []).cast<String>();
  List<Map<String, dynamic>> get toasts =>
      ((json['toasts'] as List?) ?? const []).cast<Map<String, dynamic>>();
  String get alt => json['alt'] as String? ?? '';
  Map<String, dynamic>? get quote => json['quote'] as Map<String, dynamic>?;
  Map<String, dynamic>? get persona => json['persona'] as Map<String, dynamic>?;
  List<Map<String, dynamic>> get tiles =>
      ((json['tiles'] as List?) ?? const []).cast<Map<String, dynamic>>();
}

class Generated {
  Generated({
    required this.chatName,
    required this.promptVersion,
    required this.engine,
    required this.cards,
  });

  factory Generated.fromJson(Map<String, dynamic> j) => Generated(
    chatName: j['chatName'] as String,
    promptVersion: j['promptVersion'] as String,
    engine: j['engine'] as String,
    cards: [
      for (final c in (j['cards'] as List))
        RecapCard(c as Map<String, dynamic>),
    ],
  );

  final String chatName, promptVersion, engine;
  List<RecapCard> cards;
}

class Published {
  const Published(this.id, this.url, this.deleteToken);
  final String id, url, deleteToken;
}

/// One row in "Your wraps". Lives on the phone only.
class WrapEntry {
  const WrapEntry({
    required this.id,
    required this.url,
    required this.deleteToken,
    required this.chatName,
    required this.createdAt,
    required this.punIds,
  });

  factory WrapEntry.fromJson(Map<String, dynamic> j) => WrapEntry(
    id: j['id'] as String,
    url: j['url'] as String,
    deleteToken: j['deleteToken'] as String,
    chatName: j['chatName'] as String,
    createdAt: DateTime.parse(j['createdAt'] as String),
    punIds: (j['punIds'] as List).cast<String>(),
  );

  final String id, url, deleteToken, chatName;
  final DateTime createdAt;
  final List<String> punIds;

  Map<String, dynamic> toJson() => {
    'id': id,
    'url': url,
    'deleteToken': deleteToken,
    'chatName': chatName,
    'createdAt': createdAt.toIso8601String(),
    'punIds': punIds,
  };
}

/// A chat the user picked or shared in.
class ChatSource {
  const ChatSource({required this.name, required this.text});
  final String name;
  final String text;
}
