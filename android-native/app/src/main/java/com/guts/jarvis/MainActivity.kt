package com.guts.jarvis

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.speech.RecognitionListener
import android.speech.tts.TextToSpeech
import android.Manifest
import android.content.pm.PackageManager as AndroidPackageManager
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.ContextCompat
import java.util.Locale
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey
import android.content.pm.PackageManager
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.animation.core.*
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.TextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.*
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import kotlin.math.*

private val Void = Color(0xFF030812)
private val Panel = Color(0xFF091522)
private val Blue = Color(0xFF55C8FF)
private val Red = Color(0xFFFF493F)
private val Muted = Color(0xFF8298AD)

class MainActivity : ComponentActivity() {
    private var speechRecognizer: SpeechRecognizer? = null
    private var textToSpeech: TextToSpeech? = null
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.statusBarColor = android.graphics.Color.rgb(3, 8, 18)
        window.navigationBarColor = android.graphics.Color.rgb(3, 8, 18)
        window.decorView.systemUiVisibility = 0
        textToSpeech = TextToSpeech(this) { status ->
            if (status == TextToSpeech.SUCCESS) textToSpeech?.language = Locale("pt", "BR")
        }
        setContent { MaterialTheme { AssistantScreen(::updateLauncherIcon, ::startListening, ::speak) } }
    }

    private fun speak(text: String) {
        textToSpeech?.speak(text, TextToSpeech.QUEUE_FLUSH, null, "jarvis-response")
    }

    private fun startListening(onResult: (String) -> Unit, onError: (String) -> Unit) {
        if (!SpeechRecognizer.isRecognitionAvailable(this)) {
            onError("Reconhecimento de voz não disponível neste Android.")
            return
        }
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) != AndroidPackageManager.PERMISSION_GRANTED) {
            onError("Permissão de microfone necessária. Autorize nas configurações do Android.")
            return
        }
        speechRecognizer?.destroy()
        speechRecognizer = SpeechRecognizer.createSpeechRecognizer(this).also { recognizer ->
            recognizer.setRecognitionListener(object : RecognitionListener {
                override fun onReadyForSpeech(params: Bundle?) {}
                override fun onBeginningOfSpeech() {}
                override fun onRmsChanged(rmsdB: Float) {}
                override fun onBufferReceived(buffer: ByteArray?) {}
                override fun onEndOfSpeech() {}
                override fun onError(error: Int) { onError("Não consegui reconhecer a fala. Tente novamente.") }
                override fun onResults(results: Bundle?) {
                    val text = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()
                    if (!text.isNullOrBlank()) onResult(text) else onError("Nenhuma fala reconhecida.")
                }
                override fun onPartialResults(partialResults: Bundle?) {}
                override fun onEvent(eventType: Int, params: Bundle?) {}
            })
            val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                putExtra(RecognizerIntent.EXTRA_LANGUAGE, "pt-BR")
                putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, false)
            }
            recognizer.startListening(intent)
        }
    }

    override fun onDestroy() {
        speechRecognizer?.destroy()
        textToSpeech?.stop()
        textToSpeech?.shutdown()
        super.onDestroy()
    }

    private fun updateLauncherIcon(ultron: Boolean) {
        val pm = packageManager
        val jarvis = ComponentName(this, "$packageName.JarvisLauncher")
        val ultronAlias = ComponentName(this, "$packageName.UltronLauncher")
        pm.setComponentEnabledSetting(if (ultron) ultronAlias else jarvis, PackageManager.COMPONENT_ENABLED_STATE_ENABLED, PackageManager.DONT_KILL_APP)
        pm.setComponentEnabledSetting(if (ultron) jarvis else ultronAlias, PackageManager.COMPONENT_ENABLED_STATE_DISABLED, PackageManager.DONT_KILL_APP)
    }
}

private data class ChatMessage(val role: String, val content: String)

@Composable
private fun AssistantScreen(onModeChanged: (Boolean) -> Unit, onListen: ((String) -> Unit, (String) -> Unit) -> Unit, onSpeak: (String) -> Unit) {
    val context = androidx.compose.ui.platform.LocalContext.current
    val securePrefs = remember {
        runCatching {
            val masterKey = MasterKey.Builder(context).setKeyScheme(MasterKey.KeyScheme.AES256_GCM).build()
            EncryptedSharedPreferences.create(context, "jarvis_secure", masterKey, EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV, EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM)
        }
    }
    // If Android Keystore initialization fails on a device, keep the UI usable.
    // The fallback stores chat/settings only; API keys are never persisted there.
    val prefs = remember(securePrefs) {
        securePrefs.getOrElse {
            context.getSharedPreferences("jarvis_local_fallback", Context.MODE_PRIVATE)
        }
    }
    val canStoreApiKeySecurely = securePrefs.isSuccess
    var provider by remember { mutableStateOf(prefs.getString("provider", "groq") ?: "groq") }
    var apiKey by remember { mutableStateOf(prefs.getString("api_key", "") ?: "") }
    var model by remember { mutableStateOf(prefs.getString("model", "") ?: "") }
    var showSettings by remember { mutableStateOf(false) }
    var voiceStatus by remember { mutableStateOf<String?>(null) }
    var input by remember { mutableStateOf("") }
    val micPermission = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        if (granted) onListen({ recognized -> input = recognized; voiceStatus = null }, { message -> voiceStatus = message })
        else voiceStatus = "Permissão de microfone negada."
    }
    var ultron by remember { mutableStateOf(prefs.getBoolean("ultron_mode", false)) }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    val messages = remember {
        val restored = runCatching {
            val stored = JSONArray(prefs.getString("chat_history", "[]") ?: "[]")
            (0 until stored.length()).mapNotNull { index ->
                val item = stored.optJSONObject(index) ?: return@mapNotNull null
                val role = item.optString("role")
                val content = item.optString("content")
                if ((role == "user" || role == "assistant") && content.isNotBlank()) ChatMessage(role, content) else null
            }
        }.getOrDefault(emptyList())
        mutableStateListOf<ChatMessage>().apply {
            if (restored.isEmpty()) add(ChatMessage("assistant", "Sistemas online. Como posso ajudar?"))
            else addAll(restored.takeLast(60))
        }
    }
    LaunchedEffect(messages.size) {
        val saved = JSONArray()
        messages.takeLast(60).forEach { saved.put(JSONObject().put("role", it.role).put("content", it.content)) }
        prefs.edit().putString("chat_history", saved.toString()).apply()
    }
    LaunchedEffect(ultron) { prefs.edit().putBoolean("ultron_mode", ultron).apply() }
    val scope = rememberCoroutineScope()
    val accent = if (ultron) Red else Blue
    val modeName = if (ultron) "ULTRON" else "J.A.R.V.I.S"

    Column(
        Modifier.fillMaxSize().background(Brush.verticalGradient(listOf(if (ultron) Color(0xFF1A080D) else Color(0xFF071A2D), Void, Color(0xFF01040A))))
            .statusBarsPadding().navigationBarsPadding().imePadding().padding(horizontal = 18.dp, vertical = 10.dp)
    ) {
        Row(Modifier.fillMaxWidth().padding(top = 5.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
            Column {
                Text(if (ultron) "ULTRON" else "J.A.R.V.I.S", color = accent, fontSize = 23.sp, fontWeight = FontWeight.Black, letterSpacing = if (ultron) 4.sp else 3.sp)
                Text(if (ultron) "REDE NEURAL AUTÔNOMA" else "SISTEMA DE ASSISTÊNCIA PESSOAL", color = Muted, fontSize = 8.sp, letterSpacing = 1.45.sp)
            }
            Row(verticalAlignment = Alignment.CenterVertically) {
                TextButton(onClick = { showSettings = true }) { Text("⚙", color = accent, fontSize = 17.sp) }
                TextButton(onClick = { ultron = !ultron; onModeChanged(ultron) }) {
                    Text(if (ultron) "JARVIS  ↗" else "ULTRON  ↗", color = accent, fontSize = 10.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.sp)
                }
            }
        }

        Spacer(Modifier.height(8.dp))
        Box(Modifier.fillMaxWidth().weight(0.92f), contentAlignment = Alignment.Center) {
            AndroidView(
                factory = { NativeOrbView(it, ultron) },
                update = { it.setUltron(ultron) },
                modifier = Modifier.fillMaxSize()
            )
        }
        Row(Modifier.fillMaxWidth().padding(vertical = 3.dp), horizontalArrangement = Arrangement.Center, verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(5.dp).background(if (busy) Color(0xFFFFC45C) else accent, CircleShape))
            Spacer(Modifier.width(8.dp))
            Text(if (busy) "ANALISANDO SOLICITAÇÃO" else if (ultron) "REDE ATIVA  /  AGUARDANDO" else "REAT0R ONLINE  /  PRONTO", color = accent.copy(alpha = .88f), fontSize = 9.sp, letterSpacing = 1.8.sp)
        }
        Spacer(Modifier.height(10.dp))

        Column(
            Modifier.fillMaxWidth().weight(1.08f).clip(RoundedCornerShape(20.dp))
                .background(Brush.verticalGradient(listOf(Color(0xCC0B1B2A), Color(0xCC07111D))))
                .border(1.dp, accent.copy(alpha = .24f), RoundedCornerShape(20.dp)).padding(14.dp)
        ) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("CONSOLE DE COMUNICAÇÃO", color = accent.copy(alpha = .9f), fontSize = 8.sp, letterSpacing = 1.7.sp, fontWeight = FontWeight.Bold)
                Spacer(Modifier.weight(1f))
                Text("CRIPTOGRAFIA • HTTPS", color = Muted.copy(alpha = .7f), fontSize = 7.sp, letterSpacing = .8.sp)
            }
            Spacer(Modifier.height(10.dp))
            LazyColumn(Modifier.fillMaxSize(), verticalArrangement = Arrangement.spacedBy(12.dp), reverseLayout = false) {
                items(messages) { msg ->
                    val fromUser = msg.role == "user"
                    Column(Modifier.fillMaxWidth(), horizontalAlignment = if (fromUser) Alignment.End else Alignment.Start) {
                        Text(if (fromUser) "OPERADOR" else modeName, color = accent.copy(alpha = .85f), fontSize = 8.sp, letterSpacing = 1.5.sp, fontWeight = FontWeight.Bold)
                        Spacer(Modifier.height(4.dp))
                        Box(
                            Modifier.widthIn(max = 310.dp).clip(RoundedCornerShape(if (fromUser) 16.dp else 4.dp, 16.dp, 16.dp, 16.dp))
                                .background(if (fromUser) accent.copy(alpha = .13f) else Color(0xFF101F2D))
                                .border(1.dp, accent.copy(alpha = if (fromUser) .22f else .10f), RoundedCornerShape(12.dp))
                                .padding(horizontal = 12.dp, vertical = 10.dp)
                        ) {
                            Text(msg.content, color = Color(0xFFE3EDF6), fontSize = 13.sp, lineHeight = 19.sp)
                        }
                    }
                }
                if (busy) item {
                    Text(if (ultron) "Processando padrões neurais..." else "Aguardando resposta do sistema...", color = accent, fontSize = 11.sp)
                }
                if (error != null) item { Text(error!!, color = Color(0xFFFF827A), fontSize = 11.sp) }
            }
        }
        Spacer(Modifier.height(10.dp))
        Row(
            Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(Color(0xFF0D1C2B))
                .border(1.dp, accent.copy(alpha = .42f), RoundedCornerShape(16.dp)).padding(start = 14.dp, end = 7.dp, top = 7.dp, bottom = 7.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            BasicTextField(
                value = input, onValueChange = { input = it }, modifier = Modifier.weight(1f).padding(vertical = 10.dp),
                textStyle = androidx.compose.ui.text.TextStyle(color = Color.White, fontSize = 14.sp),
                cursorBrush = Brush.linearGradient(listOf(accent, Color.White)),
                decorationBox = { inner -> if (input.isEmpty()) Text("Transmitir mensagem...", color = Muted, fontSize = 13.sp); inner() }
            )
            TextButton(onClick = {
                if (ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) == AndroidPackageManager.PERMISSION_GRANTED) {
                    onListen({ recognized -> input = recognized; voiceStatus = null }, { message -> voiceStatus = message })
                } else micPermission.launch(Manifest.permission.RECORD_AUDIO)
            }) { Text("🎙", color = accent, fontSize = 17.sp) }
            TextButton(enabled = input.isNotBlank() && !busy, onClick = {
                val prompt = input.trim()
                input = ""
                messages.add(ChatMessage("user", prompt))
                busy = true
                error = null
                scope.launch {
                    try {
                        val reply = askAssistant(messages.toList().takeLast(20), provider, apiKey, model)
                        messages.add(ChatMessage("assistant", reply))
                        onSpeak(reply)
                    } catch (e: Exception) {
                        error = e.message ?: "Falha ao conectar ao serviço de IA."
                    } finally { busy = false }
                }
            }) {
                Text(if (busy) "..." else "ENVIAR", color = accent, fontSize = 10.sp, fontWeight = FontWeight.Black, letterSpacing = .6.sp)
            }
        }
        if (voiceStatus != null) Text(voiceStatus!!, color = Color(0xFFFFB36B), fontSize = 9.sp, modifier = Modifier.padding(top = 4.dp))
        Text("IA online • voz nativa • interface Android", color = Muted.copy(alpha = .7f), fontSize = 8.sp, modifier = Modifier.padding(top = 7.dp, start = 2.dp))
        if (showSettings) {
            AlertDialog(
                onDismissRequest = { showSettings = false },
                title = { Text("CONFIGURAÇÕES DE IA", color = accent) },
                text = {
                    Column(verticalArrangement = Arrangement.spacedBy(9.dp)) {
                        Text("Provedor", color = Muted, fontSize = 11.sp)
                        Row(horizontalArrangement = Arrangement.spacedBy(5.dp), modifier = Modifier.fillMaxWidth()) {
                            listOf("groq", "openai", "gemini", "openrouter", "gateway").forEach { item ->
                                TextButton(onClick = { provider = item }) {
                                    Text(if (provider == item) "● $item" else item, color = if (provider == item) accent else Muted, fontSize = 9.sp)
                                }
                            }
                        }
                        OutlinedTextField(value = apiKey, onValueChange = { apiKey = it }, label = { Text("API key (opcional para Groq configurado no servidor)") }, singleLine = true)
                        OutlinedTextField(value = model, onValueChange = { model = it }, label = { Text("Modelo (opcional)") }, singleLine = true)
                        Text("A chave é guardada criptografada neste aparelho e enviada por HTTPS ao provedor escolhido. Não compartilhe sua chave.", color = Muted, fontSize = 10.sp)
                    }
                },
                confirmButton = {
                    TextButton(onClick = {
                        val editor = prefs.edit()
                            .putString("provider", provider)
                            .putString("model", model.trim())
                        if (canStoreApiKeySecurely) {
                            editor.putString("api_key", apiKey.trim())
                        } else {
                            editor.remove("api_key")
                            voiceStatus = "Armazenamento seguro indisponível: a chave não será salva neste aparelho."
                        }
                        editor.apply()
                        showSettings = false
                    }) { Text("SALVAR", color = accent) }
                },
                dismissButton = { TextButton(onClick = { showSettings = false }) { Text("CANCELAR") } },
                containerColor = Panel
            )
        }
    }
}

@Composable
private fun JarvisReactor(modifier: Modifier = Modifier) {
    val transition = rememberInfiniteTransition(label = "reactor")
    val rotation by transition.animateFloat(0f, 360f, infiniteRepeatable(tween(26000, easing = LinearEasing)), label = "rotation")
    val pulse by transition.animateFloat(.94f, 1.045f, infiniteRepeatable(tween(1900, easing = FastOutSlowInEasing), RepeatMode.Reverse), label = "pulse")
    Canvas(modifier) {
        val c = Offset(size.width / 2f, size.height / 2f)
        val r = size.minDimension * .285f
        drawCircle(Brush.radialGradient(listOf(Blue.copy(alpha = .30f), Blue.copy(alpha = .09f), Color.Transparent), c, r * 2.1f), r * 2.1f, c)
        drawCircle(Brush.radialGradient(listOf(Color.White.copy(alpha = .98f), Color(0xFF9BE5FF), Blue.copy(alpha = .55f), Color(0xFF061B31)), c, r * pulse), r * pulse, c)
        drawCircle(Brush.radialGradient(listOf(Color.Transparent, Blue.copy(alpha = .22f), Color.Transparent), c, r * 1.12f), r * 1.12f, c)
        for (ring in 0..4) {
            val rr = r * (1.22f + ring * .19f)
            drawCircle(Blue.copy(alpha = .46f - ring * .055f), rr, c, style = Stroke(if (ring == 0) 2.1.dp.toPx() else 1.dp.toPx()))
        }
        for (i in 0 until 72) {
            val a = Math.toRadians((i * 5.0 + rotation).toDouble())
            val inner = r * if (i % 6 == 0) 1.88f else 1.96f
            val outer = r * if (i % 6 == 0) 2.13f else 2.015f
            val p1 = Offset(c.x + cos(a).toFloat() * inner, c.y + sin(a).toFloat() * inner)
            val p2 = Offset(c.x + cos(a).toFloat() * outer, c.y + sin(a).toFloat() * outer)
            drawLine(Blue.copy(alpha = if (i % 6 == 0) .75f else .25f), p1, p2, if (i % 6 == 0) 1.5.dp.toPx() else .7.dp.toPx())
            if (i % 6 == 0) drawCircle(Color(0xFFD8F5FF), 1.8.dp.toPx(), p2)
        }
        for (i in 0..7) {
            val a = Math.toRadians((i * 45.0 - rotation * .35).toDouble())
            val rr = r * 1.48f
            val p = Offset(c.x + cos(a).toFloat() * rr, c.y + sin(a).toFloat() * rr)
            drawCircle(Blue.copy(alpha = .65f), 3.dp.toPx(), p)
        }
        drawCircle(Color.White.copy(alpha = .65f), r * .035f, c)
    }
}

@Composable
private fun UltronNeuralCore(modifier: Modifier = Modifier) {
    val transition = rememberInfiniteTransition(label = "neural")
    val rotation by transition.animateFloat(0f, 360f, infiniteRepeatable(tween(36000, easing = LinearEasing)), label = "neuralRotation")
    val pulse by transition.animateFloat(.94f, 1.06f, infiniteRepeatable(tween(1300, easing = FastOutSlowInEasing), RepeatMode.Reverse), label = "neuralPulse")
    Canvas(modifier) {
        val c = Offset(size.width / 2f, size.height / 2f)
        val r = size.minDimension * .265f
        drawCircle(Brush.radialGradient(listOf(Red.copy(alpha = .28f), Color(0xFF7D111B).copy(alpha = .12f), Color.Transparent), c, r * 2.35f), r * 2.35f, c)
        val nodes = (0 until 42).map { i ->
            val angle = Math.toRadians(i * 137.5 + rotation * (if (i % 2 == 0) .35 else -.22))
            val radius = r * (.85f + (i % 7) * .19f)
            Offset(c.x + cos(angle).toFloat() * radius, c.y + sin(angle).toFloat() * radius * .88f)
        }
        for (i in nodes.indices) {
            val p = nodes[i]
            val q = nodes[(i + 1) % nodes.size]
            val q2 = nodes[(i + 7) % nodes.size]
            drawLine(Red.copy(alpha = .26f), p, q, 1.dp.toPx())
            if (i % 2 == 0) drawLine(Color(0xFFFF756B).copy(alpha = .20f), p, q2, .7.dp.toPx())
        }
        for (i in nodes.indices) {
            val p = nodes[i]
            drawCircle(if (i % 5 == 0) Color(0xFFFFC0B8) else Red.copy(alpha = .82f), if (i % 5 == 0) 2.5.dp.toPx() else 1.45.dp.toPx(), p)
        }
        val coreRadius = r * pulse
        val organic = Path()
        for (i in 0..120) {
            val a = i / 120f * (PI.toFloat() * 2f)
            val wobble = 1f + .055f * sin(a * 5f + rotation / 32f) + .025f * cos(a * 9f - rotation / 24f)
            val p = Offset(c.x + cos(a) * coreRadius * wobble, c.y + sin(a) * coreRadius * wobble)
            if (i == 0) organic.moveTo(p.x, p.y) else organic.lineTo(p.x, p.y)
        }
        organic.close()
        drawPath(organic, Brush.radialGradient(listOf(Color(0xFFFFC1B8), Red, Color(0xFF7A0C18), Color(0xFF21070D)), c, coreRadius * 1.2f))
        drawPath(organic, Color(0xFFFF786E).copy(alpha = .8f), style = Stroke(2.dp.toPx()))
        drawCircle(Brush.radialGradient(listOf(Color.White.copy(alpha = .8f), Color(0xFFFF7B70).copy(alpha = .4f), Color.Transparent), c, coreRadius * .75f), coreRadius * .75f, c)
        for (i in 0..11) {
            val a = Math.toRadians(i * 30.0 + rotation)
            val p = Offset(c.x + cos(a).toFloat() * r * 1.78f, c.y + sin(a).toFloat() * r * 1.78f)
            drawCircle(Red.copy(alpha = .6f), 2.dp.toPx(), p)
        }
    }
}

private suspend fun askAssistant(history: List<ChatMessage>, provider: String, apiKey: String, model: String): String = withContext(Dispatchers.IO) {
    val connection = (URL("https://jarvis-ia-guts-cd80.vercel.app/api/chat").openConnection() as HttpURLConnection).apply {
        requestMethod = "POST"
        connectTimeout = 15000
        readTimeout = 90000
        doOutput = true
        setRequestProperty("Content-Type", "application/json")
    }
    try {
        val array = JSONArray()
        history.filter { it.role == "user" || it.role == "assistant" }.forEach {
            array.put(JSONObject().put("role", it.role).put("content", it.content))
        }
        val body = JSONObject().put("messages", array).put("mode", "chat").put("provider", provider).put("apiKey", apiKey).put("model", model)
        connection.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
        val code = connection.responseCode
        val stream = if (code in 200..299) connection.inputStream else connection.errorStream
        val json = JSONObject(stream.bufferedReader().use { it.readText() })
        if (code !in 200..299) throw IllegalStateException(json.optString("error").ifBlank { "Erro HTTP $code" })
        json.optString("message").takeIf { it.isNotBlank() } ?: throw IllegalStateException("O serviço de IA retornou uma resposta vazia.")
    } finally { connection.disconnect() }
}
