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

class XoView {
  final String code;
  final List<String> board;
  final String turn; // X | O
  final String status; // waiting | playing | won | draw
  final String? winner;
  final List<int> line;
  final String? me; // X | O | null
  final String xName;
  final int xWins;
  final String? oName;
  final int oWins;

  XoView({
    required this.code,
    required this.board,
    required this.turn,
    required this.status,
    required this.winner,
    required this.line,
    required this.me,
    required this.xName,
    required this.xWins,
    required this.oName,
    required this.oWins,
  });

  factory XoView.fromJson(Map<String, dynamic> j) {
    final x = j['players']['X'] as Map<String, dynamic>;
    final o = j['players']['O'] as Map<String, dynamic>?;
    return XoView(
      code: j['code'],
      board: List<String>.from(j['board']),
      turn: j['turn'],
      status: j['status'],
      winner: j['winner'],
      line: j['line'] == null ? const [] : List<int>.from(j['line']),
      me: j['me'],
      xName: x['name'],
      xWins: x['wins'],
      oName: o?['name'],
      oWins: o?['wins'] ?? 0,
    );
  }

  bool get myTurn => status == 'playing' && me == turn;
}
