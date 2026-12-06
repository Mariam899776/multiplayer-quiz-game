import 'dart:math';

import 'package:flutter/material.dart';

const xoWinLines = <List<int>>[
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

/// 'X', 'O' or null when nobody has three in a row yet.
String? xoWinner(List<String> board) {
  for (final line in xoWinLines) {
    final a = board[line[0]];
    if (a.isNotEmpty && a == board[line[1]] && a == board[line[2]]) return a;
  }
  return null;
}

List<int>? xoWinningLine(List<String> board) {
  for (final line in xoWinLines) {
    final a = board[line[0]];
    if (a.isNotEmpty && a == board[line[1]] && a == board[line[2]]) return line;
  }
  return null;
}

bool xoBoardFull(List<String> board) => board.every((c) => c.isNotEmpty);

/// The computer's move for [me] on [board].
///
/// easy: anything. normal: win, block, then centre or a corner. hard: perfect
/// play, so the best a human can do is draw.
int? xoBotMove(List<String> board, String me, {String level = 'normal', Random? rnd}) {
  final empty = [for (var i = 0; i < 9; i++) if (board[i].isEmpty) i];
  if (empty.isEmpty) return null;
  final r = rnd ?? Random();
  final them = me == 'X' ? 'O' : 'X';

  if (level == 'easy') return empty[r.nextInt(empty.length)];

  for (final i in empty) {
    final b = List<String>.from(board)..[i] = me;
    if (xoWinner(b) == me) return i;
  }
  for (final i in empty) {
    final b = List<String>.from(board)..[i] = them;
    if (xoWinner(b) == them) return i;
  }

  if (level == 'normal') {
    if (board[4].isEmpty) return 4;
    final corners = [0, 2, 6, 8].where((i) => board[i].isEmpty).toList();
    if (corners.isNotEmpty) return corners[r.nextInt(corners.length)];
    return empty[r.nextInt(empty.length)];
  }

  var bestScore = -1000;
  int? best;
  for (final i in empty) {
    final b = List<String>.from(board)..[i] = me;
    final score = _minimax(b, them, me, 0);
    if (score > bestScore) {
      bestScore = score;
      best = i;
    }
  }
  return best;
}

int _minimax(List<String> board, String turn, String me, int depth) {
  final winner = xoWinner(board);
  if (winner == me) return 10 - depth;
  if (winner != null) return depth - 10;
  if (xoBoardFull(board)) return 0;
  final other = turn == 'X' ? 'O' : 'X';
  var best = turn == me ? -1000 : 1000;
  for (var i = 0; i < 9; i++) {
    if (board[i].isNotEmpty) continue;
    board[i] = turn;
    final score = _minimax(board, other, me, depth + 1);
    board[i] = '';
    best = turn == me ? max(best, score) : min(best, score);
  }
  return best;
}

/// XO against the computer. Runs entirely on the device.
class XoBotScreen extends StatefulWidget {
  const XoBotScreen({super.key});
  @override
  State<XoBotScreen> createState() => _XoBotScreenState();
}

class _XoBotScreenState extends State<XoBotScreen> {
  List<String> board = List.filled(9, '');
  String level = 'normal';
  int wins = 0;
  int losses = 0;
  int draws = 0;
  bool thinking = false;
  String status = 'Your turn';

  void _newGame() {
    setState(() {
      board = List.filled(9, '');
      thinking = false;
      status = 'Your turn';
    });
  }

  void _tap(int i) {
    if (board[i].isNotEmpty || thinking || xoWinner(board) != null || xoBoardFull(board)) return;
    setState(() => board[i] = 'X');
    _afterMove();
  }

  void _afterMove() {
    if (xoWinner(board) == 'X') {
      setState(() {
        wins += 1;
        status = '🎉 You won!';
      });
      return;
    }
    if (xoBoardFull(board)) {
      setState(() {
        draws += 1;
        status = 'Draw';
      });
      return;
    }
    setState(() {
      thinking = true;
      status = 'Computer is thinking...';
    });
    Future.delayed(const Duration(milliseconds: 450), () {
      if (!mounted) return;
      final move = xoBotMove(board, 'O', level: level);
      setState(() {
        if (move != null) board[move] = 'O';
        thinking = false;
        if (xoWinner(board) == 'O') {
          losses += 1;
          status = 'The computer won. Try again!';
        } else if (xoBoardFull(board)) {
          draws += 1;
          status = 'Draw';
        } else {
          status = 'Your turn';
        }
      });
    });
  }

  @override
  Widget build(BuildContext context) {
    final line = xoWinningLine(board);
    return Scaffold(
      appBar: AppBar(title: const Text('XO vs computer'), centerTitle: true),
      body: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 460),
            child: ListView(
              padding: const EdgeInsets.all(20),
              children: [
                const Text('You are X, the computer is O. No internet needed.', textAlign: TextAlign.center),
                const SizedBox(height: 12),
                Wrap(
                  alignment: WrapAlignment.center,
                  spacing: 8,
                  children: [
                    for (final l in const [('easy', 'Easy'), ('normal', 'Normal'), ('hard', 'Hard')])
                      ChoiceChip(
                        key: Key('xoLevel_${l.$1}'),
                        label: Text(l.$2),
                        selected: level == l.$1,
                        onSelected: (_) => setState(() {
                          level = l.$1;
                          board = List.filled(9, '');
                          thinking = false;
                          status = 'Your turn';
                        }),
                      ),
                  ],
                ),
                const SizedBox(height: 16),
                Text(status, key: const Key('xoBotStatus'), textAlign: TextAlign.center,
                    style: Theme.of(context).textTheme.titleLarge),
                const SizedBox(height: 16),
                AspectRatio(
                  aspectRatio: 1,
                  child: GridView.count(
                    crossAxisCount: 3,
                    mainAxisSpacing: 8,
                    crossAxisSpacing: 8,
                    physics: const NeverScrollableScrollPhysics(),
                    children: [for (var i = 0; i < 9; i++) _cell(i, line)],
                  ),
                ),
                const SizedBox(height: 16),
                Text('You $wins · Computer $losses · Draws $draws', textAlign: TextAlign.center),
                const SizedBox(height: 12),
                FilledButton(
                  key: const Key('xoBotNewGame'),
                  onPressed: _newGame,
                  child: const Text('New game'),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  Widget _cell(int i, List<int>? line) {
    final mark = board[i];
    final inLine = line != null && line.contains(i);
    final color = mark == 'O' ? Colors.red.shade700 : Colors.white;
    return InkWell(
      key: Key('xoBotCell$i'),
      onTap: () => _tap(i),
      borderRadius: BorderRadius.circular(12),
      child: Container(
        decoration: BoxDecoration(
          color: inLine ? color.withValues(alpha: 0.15) : Colors.grey.shade900,
          borderRadius: BorderRadius.circular(12),
          border: Border.all(color: inLine ? color : Colors.grey.shade700, width: inLine ? 3 : 1),
        ),
        alignment: Alignment.center,
        child: Text(mark, style: TextStyle(fontSize: 64, fontWeight: FontWeight.bold, color: color)),
      ),
    );
  }
}
