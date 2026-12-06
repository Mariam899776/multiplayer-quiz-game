import 'dart:async';
import 'package:flutter/material.dart';
import 'api.dart';
import 'connectivity.dart';
import 'models.dart';
import 'solo.dart';
import 'store.dart';
import 'sync.dart';
import 'xo.dart';
import 'xo_bot.dart';

void main() {
  // On the web the page origin is the server. For local dev use --dart-define=API=http://localhost:3000
  const fromEnv = String.fromEnvironment('API');
  runApp(QuizApp(api: Api(fromEnv.isNotEmpty ? fromEnv : Uri.base.origin)));
}

const seed = Color(0xFFA50D16);

class QuizApp extends StatefulWidget {
  final Api api;
  const QuizApp({super.key, required this.api});
  @override
  State<QuizApp> createState() => _QuizAppState();
}

class _QuizAppState extends State<QuizApp> {
  late final Connectivity connectivity = Connectivity(widget.api);
  late final ResultStore store = ResultStore();
  final messenger = GlobalKey<ScaffoldMessengerState>();
  bool _wasOnline = true;

  @override
  void initState() {
    super.initState();
    connectivity.addListener(_onConnectivityChange);
    connectivity.start();
    _wasOnline = connectivity.online;
    // Results left over from a round played offline last time.
    _syncNow();
  }

  @override
  void dispose() {
    connectivity.removeListener(_onConnectivityChange);
    connectivity.dispose();
    super.dispose();
  }

  /// Results finished offline go to the server the moment it is reachable.
  Future<void> _onConnectivityChange() async {
    final online = connectivity.online;
    final cameBack = online && !_wasOnline;
    _wasOnline = online;
    if (!cameBack) return;
    await _syncNow();
  }

  Future<void> _syncNow() async {
    final sent = await syncPendingResults(widget.api, store);
    if (sent > 0 && mounted) {
      messenger.currentState?.showSnackBar(SnackBar(
        content: Text(sent == 1 ? 'Your offline result is synced' : '$sent offline results are synced'),
      ));
    }
  }

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Quiz Duel',
      debugShowCheckedModeBanner: false,
      scaffoldMessengerKey: messenger,
      locale: const Locale('en'),
      builder: (context, child) =>
          Directionality(textDirection: TextDirection.ltr, child: child!),
      theme: ThemeData(
        colorScheme: ColorScheme.fromSeed(seedColor: seed, brightness: Brightness.dark, surface: const Color(0xFF0B0B0B)).copyWith(primary: const Color(0xFFA50D16), onPrimary: Colors.white),
        scaffoldBackgroundColor: const Color(0xFF0B0B0B),
        outlinedButtonTheme: OutlinedButtonThemeData(style: OutlinedButton.styleFrom(foregroundColor: const Color(0xFFE0555D), side: const BorderSide(color: Color(0xFFA50D16), width: 2))),
        appBarTheme: const AppBarTheme(backgroundColor: Color(0xFF0B0B0B), foregroundColor: Colors.white),
        useMaterial3: true,
        fontFamily: 'Roboto',
      ),
      home: Uri.base.queryParameters['game'] == 'xo'
          ? XoHomeScreen(api: widget.api)
          : HomeScreen(api: widget.api, store: store, connectivity: connectivity),
    );
  }
}

void showError(BuildContext context, Object e) {
  final text = e is ApiException ? e.message : e.toString();
  ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(text)));
}

/// Shown when the server cannot be reached. The offline games stay available.
class OfflineBanner extends StatelessWidget {
  const OfflineBanner({super.key});

  @override
  Widget build(BuildContext context) {
    return Container(
      margin: const EdgeInsets.only(bottom: 16),
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
      decoration: BoxDecoration(
        color: const Color(0xFF2A0A0D),
        border: Border.all(color: const Color(0xFFA50D16), width: 1.5),
        borderRadius: BorderRadius.circular(12),
      ),
      child: const Row(children: [
        Icon(Icons.wifi_off_rounded, size: 20, color: Color(0xFFE0555D)),
        SizedBox(width: 10),
        Expanded(
          child: Text('You are offline. Solo and XO vs computer still work.',
              key: Key('offlineBanner')),
        ),
      ]),
    );
  }
}

class HomeScreen extends StatefulWidget {
  final Api api;
  final ResultStore store;
  final Connectivity connectivity;
  const HomeScreen({super.key, required this.api, required this.store, required this.connectivity});
  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  final name = TextEditingController();
  final code = TextEditingController();
  bool busy = false;
  SoloResult? best;

  @override
  void initState() {
    super.initState();
    widget.store.lastName().then((n) {
      if (mounted && n.isNotEmpty && name.text.isEmpty) name.text = n;
    });
    widget.store.best().then((b) {
      if (mounted) setState(() => best = b);
    });
  }

  @override
  void dispose() {
    name.dispose();
    code.dispose();
    super.dispose();
  }

  Future<void> _enter(Future<({String code, String playerId})> Function() action) async {
    if (name.text.trim().isEmpty) {
      showError(context, 'Enter your name first');
      return;
    }
    setState(() => busy = true);
    try {
      final r = await action();
      if (!mounted) return;
      Navigator.of(context).push(MaterialPageRoute(
          builder: (_) => RoomScreen(api: widget.api, code: r.code, playerId: r.playerId)));
    } on NetworkException {
      widget.connectivity.markOffline();
      if (mounted) showError(context, 'No internet right now. Solo and XO vs computer still work.');
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  void _solo() {
    Navigator.of(context)
        .push(MaterialPageRoute(
          builder: (_) => SoloSetupScreen(
              api: widget.api, store: widget.store, initialName: name.text.trim()),
        ))
        .then((_) {
      widget.store.best().then((b) {
        if (mounted) setState(() => best = b);
      });
    });
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Scaffold(
      body: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 420),
            child: ListenableBuilder(
              listenable: widget.connectivity,
              builder: (context, _) => ListView(
                padding: const EdgeInsets.all(24),
                shrinkWrap: true,
                children: [
                  if (!widget.connectivity.online) const OfflineBanner(),
                  Icon(Icons.emoji_events_rounded, size: 84, color: scheme.primary),
                  const SizedBox(height: 8),
                  Text('Quiz Duel',
                      textAlign: TextAlign.center,
                      style: Theme.of(context).textTheme.headlineLarge?.copyWith(fontWeight: FontWeight.bold)),
                  const SizedBox(height: 4),
                  const Text('Fast questions. The quickest and smartest wins', textAlign: TextAlign.center),
                  const SizedBox(height: 20),
                  TextField(
                    key: const Key('nameField'),
                    controller: name,
                    maxLength: 16,
                    decoration: const InputDecoration(labelText: 'Your name', border: OutlineInputBorder()),
                  ),
                  const SizedBox(height: 4),
                  FilledButton.icon(
                    key: const Key('soloButton'),
                    onPressed: busy ? null : _solo,
                    icon: const Icon(Icons.play_arrow_rounded),
                    label: const Text('Play solo (works offline)'),
                  ),
                  if (best != null)
                    Padding(
                      padding: const EdgeInsets.only(top: 6),
                      child: Text(
                        'Best solo score: ${best!.score} · ${best!.correct}/${best!.total}',
                        key: const Key('bestSolo'),
                        textAlign: TextAlign.center,
                        style: TextStyle(color: scheme.onSurfaceVariant),
                      ),
                    ),
                  const Padding(padding: EdgeInsets.symmetric(vertical: 16), child: Divider()),
                  Text('Play with friends', textAlign: TextAlign.center, style: Theme.of(context).textTheme.titleSmall),
                  const SizedBox(height: 8),
                  FilledButton.tonalIcon(
                    key: const Key('createButton'),
                    onPressed: busy ? null : () => _enter(() => widget.api.createRoom(name.text.trim())),
                    icon: const Icon(Icons.add),
                    label: const Text('Create a new room'),
                  ),
                  const SizedBox(height: 12),
                  TextField(
                    key: const Key('codeField'),
                    controller: code,
                    maxLength: 4,
                    textCapitalization: TextCapitalization.characters,
                    textDirection: TextDirection.ltr,
                    decoration: const InputDecoration(labelText: 'Room code (4 letters)', border: OutlineInputBorder()),
                  ),
                  const SizedBox(height: 4),
                  OutlinedButton.icon(
                    key: const Key('joinButton'),
                    onPressed: busy ? null : () => _enter(() => widget.api.joinRoom(code.text, name.text.trim())),
                    icon: const Icon(Icons.login),
                    label: const Text('Join room'),
                  ),
                  const Padding(padding: EdgeInsets.symmetric(vertical: 16), child: Divider()),
                  FilledButton.tonalIcon(
                    key: const Key('xoButton'),
                    onPressed: () => Navigator.of(context)
                        .push(MaterialPageRoute(builder: (_) => XoHomeScreen(api: widget.api))),
                    icon: const Icon(Icons.grid_3x3),
                    label: const Text('Play XO with a friend'),
                  ),
                  const SizedBox(height: 8),
                  OutlinedButton.icon(
                    key: const Key('xoBotButton'),
                    onPressed: () => Navigator.of(context)
                        .push(MaterialPageRoute(builder: (_) => const XoBotScreen())),
                    icon: const Icon(Icons.smart_toy_outlined),
                    label: const Text('Play XO vs computer (offline)'),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class RoomScreen extends StatefulWidget {
  final Api api;
  final String code;
  final String playerId;
  const RoomScreen({super.key, required this.api, required this.code, required this.playerId});
  @override
  State<RoomScreen> createState() => _RoomScreenState();
}

class _RoomScreenState extends State<RoomScreen> {
  RoomView? view;
  Timer? timer;
  String? error;
  DateTime fetchedAt = DateTime.now();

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
      final v = await widget.api.getRoom(widget.code, widget.playerId);
      if (!mounted) return;
      setState(() {
        view = v;
        error = null;
        fetchedAt = DateTime.now();
      });
    } catch (e) {
      if (mounted) setState(() => error = e.toString());
    }
  }

  @override
  Widget build(BuildContext context) {
    final v = view;
    return Scaffold(
      appBar: AppBar(
        title: Text('Room ${widget.code}', textDirection: TextDirection.ltr),
        centerTitle: true,
      ),
      body: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 520),
            child: v == null
                ? Center(child: error != null ? Text(error!) : const CircularProgressIndicator())
                : switch (v.phase) {
                    'lobby' => LobbyView(api: widget.api, view: v, playerId: widget.playerId),
                    'question' || 'reveal' => QuestionView(
                        api: widget.api, view: v, playerId: widget.playerId, fetchedAt: fetchedAt),
                    _ => ResultsView(view: v, playerId: widget.playerId),
                  },
          ),
        ),
      ),
    );
  }
}

class LobbyView extends StatefulWidget {
  final Api api;
  final RoomView view;
  final String playerId;
  const LobbyView({super.key, required this.api, required this.view, required this.playerId});
  @override
  State<LobbyView> createState() => _LobbyViewState();
}

class _LobbyViewState extends State<LobbyView> {
  int rounds = 8;

  @override
  Widget build(BuildContext context) {
    final v = widget.view;
    return ListView(
      padding: const EdgeInsets.all(20),
      children: [
        const Text('Send this code to your friends', textAlign: TextAlign.center),
        const SizedBox(height: 8),
        Center(
          child: Container(
            padding: const EdgeInsets.symmetric(horizontal: 28, vertical: 12),
            decoration: BoxDecoration(
              color: Theme.of(context).colorScheme.primaryContainer,
              borderRadius: BorderRadius.circular(16),
            ),
            child: Text(v.code,
                textDirection: TextDirection.ltr,
                style: const TextStyle(fontSize: 48, fontWeight: FontWeight.bold, letterSpacing: 8)),
          ),
        ),
        const SizedBox(height: 20),
        Text('Players (${v.players.length})', style: Theme.of(context).textTheme.titleMedium),
        for (final p in v.players)
          ListTile(
            leading: CircleAvatar(child: Text(p.name.characters.first)),
            title: Text(p.name + (p.id == widget.playerId ? ' (you)' : '')),
          ),
        const SizedBox(height: 12),
        if (v.isHost) ...[
          Row(children: [
            const Text('Number of questions'),
            Expanded(
              child: Slider(
                value: rounds.toDouble(),
                min: 3,
                max: 15,
                divisions: 12,
                label: '$rounds',
                onChanged: (x) => setState(() => rounds = x.round()),
              ),
            ),
            Text('$rounds'),
          ]),
          FilledButton(
            key: const Key('startButton'),
            onPressed: v.players.length < 2
                ? null
                : () async {
                    try {
                      await widget.api.start(v.code, widget.playerId, rounds);
                    } catch (e) {
                      if (context.mounted) showError(context, e);
                    }
                  },
            child: Text(v.players.length < 2 ? 'Wait for at least one more player' : 'Start game'),
          ),
        ] else
          const Text('Waiting for the host to start...', textAlign: TextAlign.center),
      ],
    );
  }
}

class QuestionView extends StatelessWidget {
  final Api api;
  final RoomView view;
  final String playerId;
  final DateTime fetchedAt;
  const QuestionView(
      {super.key, required this.api, required this.view, required this.playerId, required this.fetchedAt});

  @override
  Widget build(BuildContext context) {
    final v = view;
    final reveal = v.phase == 'reveal';
    final scheme = Theme.of(context).colorScheme;
    final total = reveal ? 4000 : 15000;
    final left = (v.msLeft - DateTime.now().difference(fetchedAt).inMilliseconds).clamp(0, total);
    final locked = reveal || v.myChoice != null;

    return ListView(
      padding: const EdgeInsets.all(20),
      children: [
        Text('Question ${v.index + 1} of ${v.total}', textAlign: TextAlign.center),
        const SizedBox(height: 8),
        LinearProgressIndicator(value: left / total, minHeight: 8, borderRadius: BorderRadius.circular(8)),
        const SizedBox(height: 20),
        Text(v.questionText ?? '',
            key: const Key('questionText'),
            textAlign: TextAlign.center,
            style: Theme.of(context).textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.bold)),
        const SizedBox(height: 20),
        for (var i = 0; i < v.choices.length; i++)
          Padding(
            padding: const EdgeInsets.only(bottom: 10),
            child: _choice(context, i, scheme, reveal, locked),
          ),
        const SizedBox(height: 8),
        if (!reveal)
          Text(
            v.myChoice == null
                ? 'Pick your answer fast. Speed earns more points'
                : 'Done! Waiting for the others (${v.players.where((p) => p.answered == true).length}/${v.players.length})',
            textAlign: TextAlign.center,
          )
        else
          _scoreRow(context),
      ],
    );
  }

  Widget _choice(BuildContext context, int i, ColorScheme scheme, bool reveal, bool locked) {
    Color? bg;
    IconData? icon;
    if (reveal) {
      if (i == view.correct) {
        bg = Colors.green.shade900;
        icon = Icons.check_circle;
      } else if (i == view.myChoice) {
        bg = const Color(0xFF5A0A10);
        icon = Icons.cancel;
      }
    } else if (i == view.myChoice) {
      bg = scheme.primaryContainer;
    }
    return SizedBox(
      height: 56,
      child: OutlinedButton(
        key: Key('choice$i'),
        style: OutlinedButton.styleFrom(backgroundColor: bg),
        onPressed: locked
            ? null
            : () async {
                try {
                  await api.answer(view.code, playerId, i);
                } catch (e) {
                  if (context.mounted) showError(context, e);
                }
              },
        child: Row(children: [
          Expanded(child: Text(view.choices[i], style: const TextStyle(fontSize: 17))),
          if (icon != null) Icon(icon, color: i == view.correct ? Colors.green : Colors.red),
        ]),
      ),
    );
  }

  Widget _scoreRow(BuildContext context) {
    final top = view.leaderboard;
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Column(children: [
          const Text('Leaderboard', style: TextStyle(fontWeight: FontWeight.bold)),
          for (final p in top)
            Row(children: [
              Expanded(child: Text(p.name + (p.id == playerId ? ' (you)' : ''))),
              Text('${p.score}'),
            ]),
        ]),
      ),
    );
  }
}

class ResultsView extends StatelessWidget {
  final RoomView view;
  final String playerId;
  const ResultsView({super.key, required this.view, required this.playerId});

  @override
  Widget build(BuildContext context) {
    final board = view.leaderboard;
    final win = board.isNotEmpty && board.first.id == playerId;
    const medals = ['🥇', '🥈', '🥉'];
    return ListView(
      padding: const EdgeInsets.all(20),
      children: [
        Text(win ? '🎉 Congrats, you won!' : 'Game over',
            textAlign: TextAlign.center, style: Theme.of(context).textTheme.headlineMedium),
        const SizedBox(height: 16),
        for (var i = 0; i < board.length; i++)
          Card(
            color: board[i].id == playerId ? Theme.of(context).colorScheme.primaryContainer : null,
            child: ListTile(
              leading: Text(i < 3 ? medals[i] : '${i + 1}', style: const TextStyle(fontSize: 26)),
              title: Text(board[i].name),
              trailing: Text('${board[i].score}', style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 18)),
            ),
          ),
        const SizedBox(height: 16),
        FilledButton(
          key: const Key('homeButton'),
          onPressed: () => Navigator.of(context).popUntil((r) => r.isFirst),
          child: const Text('Home'),
        ),
      ],
    );
  }
}
