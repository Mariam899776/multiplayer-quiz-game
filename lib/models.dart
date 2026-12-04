class Player {
  final String id;
  final String name;
  final int score;
  final bool? answered;
  Player(this.id, this.name, this.score, this.answered);
  factory Player.fromJson(Map<String, dynamic> j) =>
      Player(j['id'], j['name'], j['score'], j['answered']);
}

class RoomView {
  final String code;
  final String phase; // lobby | question | reveal | finished
  final bool isHost;
  final int total;
  final int index;
  final List<Player> players;
  final List<Player> leaderboard;
  final String? questionText;
  final List<String> choices;
  final int msLeft;
  final int? myChoice;
  final int? correct;

  RoomView({
    required this.code,
    required this.phase,
    required this.isHost,
    required this.total,
    required this.index,
    required this.players,
    required this.leaderboard,
    this.questionText,
    this.choices = const [],
    this.msLeft = 0,
    this.myChoice,
    this.correct,
  });

  factory RoomView.fromJson(Map<String, dynamic> j) {
    final q = j['question'] as Map<String, dynamic>?;
    return RoomView(
      code: j['code'],
      phase: j['phase'],
      isHost: j['isHost'] == true,
      total: j['total'],
      index: j['index'],
      players: (j['players'] as List).map((e) => Player.fromJson(e)).toList(),
      leaderboard:
          (j['leaderboard'] as List).map((e) => Player.fromJson(e)).toList(),
      questionText: q?['text'],
      choices: q == null ? const [] : List<String>.from(q['choices']),
      msLeft: (j['msLeft'] ?? 0) as int,
      myChoice: j['myChoice'],
      correct: j['correct'],
    );
  }
}
