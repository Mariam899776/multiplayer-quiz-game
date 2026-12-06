import 'dart:async';
import 'package:flutter/material.dart';
import 'api.dart';
import 'models.dart';
import 'xo_bot.dart';

const xColor = Colors.white;
final oColor = Colors.red.shade700;

class XoHomeScreen extends StatefulWidget {
  final Api api;
  const XoHomeScreen({super.key, required this.api});
  @override
  State<XoHomeScreen> createState() => _XoHomeScreenState();
}

class _XoHomeScreenState extends State<XoHomeScreen> {
  final name = TextEditingController();
  final code = TextEditingController();
  bool busy = false;

  Future<void> _enter(Future<({String code, String playerId})> Function() action) async {
    if (name.text.trim().isEmpty) {
      ScaffoldMessenger.of(context)
          .showSnackBar(const SnackBar(content: Text('Enter your name first')));
      return;
    }
    setState(() => busy = true);
    try {
      final r = await action();
      if (!mounted) return;
      Navigator.of(context).push(MaterialPageRoute(
          builder: (_) => XoRoomScreen(api: widget.api, code: r.code, playerId: r.playerId)));
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString())));
      }
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('XO Game'), centerTitle: true),
      body: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 420),
          child: ListView(
            padding: const EdgeInsets.all(24),
            shrinkWrap: true,
            children: [
              Row(mainAxisAlignment: MainAxisAlignment.center, children: [
                Text('X', style: TextStyle(fontSize: 72, fontWeight: FontWeight.bold, color: xColor)),
                const SizedBox(width: 16),
                Text('O', style: TextStyle(fontSize: 72, fontWeight: FontWeight.bold, color: oColor)),
              ]),
              const Text('Play online with a friend. The room host is X (white) and the guest is O (red)',
                  textAlign: TextAlign.center),
              const SizedBox(height: 24),
              TextField(
                key: const Key('xoNameField'),
                controller: name,
                maxLength: 16,
                decoration: const InputDecoration(labelText: 'Your name', border: OutlineInputBorder()),
              ),
              FilledButton.icon(
                key: const Key('xoCreateButton'),
                onPressed: busy ? null : () => _enter(() => widget.api.createXo(name.text.trim())),
                icon: const Icon(Icons.add),
                label: const Text('Create a room'),
              ),
              const Padding(padding: EdgeInsets.symmetric(vertical: 16), child: Divider()),
              TextField(
                key: const Key('xoCodeField'),
                controller: code,
                maxLength: 4,
                textCapitalization: TextCapitalization.characters,
                textDirection: TextDirection.ltr,
                decoration: const InputDecoration(labelText: 'Room code (4 letters)', border: OutlineInputBorder()),
              ),
              OutlinedButton.icon(
                key: const Key('xoJoinButton'),
                onPressed: busy ? null : () => _enter(() => widget.api.joinXo(code.text, name.text.trim())),
                icon: const Icon(Icons.login),
                label: const Text('Join room'),
              ),
              const Padding(padding: EdgeInsets.symmetric(vertical: 16), child: Divider()),
              OutlinedButton.icon(
                key: const Key('xoBotHomeButton'),
                onPressed: () => Navigator.of(context)
                    .push(MaterialPageRoute(builder: (_) => const XoBotScreen())),
                icon: const Icon(Icons.smart_toy_outlined),
                label: const Text('Play vs computer (offline)'),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class XoRoomScreen extends StatefulWidget {
  final Api api;
  final String code;
  final String playerId;
  const XoRoomScreen({super.key, required this.api, required this.code, required this.playerId});
  @override
  State<XoRoomScreen> createState() => _XoRoomScreenState();
}

class _XoRoomScreenState extends State<XoRoomScreen> {
  XoView? view;
  Timer? timer;
  String? error;

  @override
  void initState() {
    super.initState();
    _poll();
    timer = Timer.periodic(const Duration(milliseconds: 800), (_) => _poll());
  }

  @override
  void dispose() {
    timer?.cancel();
    super.dispose();
  }

  Future<void> _poll() async {
    try {
      final v = await widget.api.getXo(widget.code, widget.playerId);
      if (mounted) setState(() { view = v; error = null; });
    } catch (e) {
      if (mounted) setState(() => error = e.toString());
    }
  }

  Future<void> _tap(int i) async {
    try {
      await widget.api.xoMove(widget.code, widget.playerId, i);
      await _poll();
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString())));
      }
    }
  }

  String _status(XoView v) {
    switch (v.status) {
      case 'waiting':
        return 'Waiting for your friend to join with the code';
      case 'won':
        return v.winner == v.me ? '🎉 You won!' : 'Your friend won. Try again!';
      case 'draw':
        return 'Draw';
      default:
        return v.myTurn ? 'Your turn' : "Your friend's turn";
    }
  }

  @override
  Widget build(BuildContext context) {
    final v = view;
    return Scaffold(
      appBar: AppBar(title: Text('XO room ${widget.code}', textDirection: TextDirection.ltr), centerTitle: true),
      body: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 420),
            child: v == null
                ? Center(child: error != null ? Text(error!) : const CircularProgressIndicator())
                : ListView(
                    padding: const EdgeInsets.all(20),
                    children: [
                      Row(children: [
                        Expanded(child: _playerTag('X', v.xName, v.xWins, xColor, v)),
                        Expanded(child: _playerTag('O', v.oName ?? '...', v.oWins, oColor, v)),
                      ]),
                      const SizedBox(height: 16),
                      Text(_status(v),
                          key: const Key('xoStatus'),
                          textAlign: TextAlign.center,
                          style: Theme.of(context).textTheme.titleLarge),
                      const SizedBox(height: 16),
                      AspectRatio(
                        aspectRatio: 1,
                        child: GridView.count(
                          crossAxisCount: 3,
                          mainAxisSpacing: 8,
                          crossAxisSpacing: 8,
                          physics: const NeverScrollableScrollPhysics(),
                          children: [for (var i = 0; i < 9; i++) _cell(v, i)],
                        ),
                      ),
                      const SizedBox(height: 16),
                      if (v.status == 'won' || v.status == 'draw')
                        FilledButton(
                          key: const Key('xoRematch'),
                          onPressed: () async {
                            try {
                              await widget.api.xoRematch(widget.code, widget.playerId);
                              await _poll();
                            } catch (_) {}
                          },
                          child: const Text('New round'),
                        ),
                    ],
                  ),
          ),
        ),
      ),
    );
  }

  Widget _playerTag(String mark, String name, int wins, Color color, XoView v) {
    final isMe = v.me == mark;
    final active = v.status == 'playing' && v.turn == mark;
    return Container(
      margin: const EdgeInsets.symmetric(horizontal: 4),
      padding: const EdgeInsets.all(10),
      decoration: BoxDecoration(
        border: Border.all(color: active ? color : Colors.grey.shade700, width: active ? 3 : 1),
        borderRadius: BorderRadius.circular(12),
      ),
      child: Column(children: [
        Text(mark, style: TextStyle(fontSize: 28, fontWeight: FontWeight.bold, color: color)),
        Text(name + (isMe ? ' (you)' : ''), overflow: TextOverflow.ellipsis),
        Text('Wins: $wins'),
      ]),
    );
  }

  Widget _cell(XoView v, int i) {
    final mark = v.board[i];
    final inLine = v.line.contains(i);
    final color = mark == 'X' ? xColor : oColor;
    return InkWell(
      key: Key('cell$i'),
      onTap: v.myTurn && mark.isEmpty ? () => _tap(i) : null,
      borderRadius: BorderRadius.circular(12),
      child: Container(
        decoration: BoxDecoration(
          color: inLine ? color.withOpacity(0.15) : Colors.grey.shade900,
          borderRadius: BorderRadius.circular(12),
          border: Border.all(color: inLine ? color : Colors.grey.shade700, width: inLine ? 3 : 1),
        ),
        alignment: Alignment.center,
        child: Text(mark, style: TextStyle(fontSize: 64, fontWeight: FontWeight.bold, color: color)),
      ),
    );
  }
}
