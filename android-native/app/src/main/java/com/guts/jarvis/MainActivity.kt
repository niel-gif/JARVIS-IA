package com.guts.jarvis

import android.content.ComponentName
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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.*
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

private val Night = Color(0xFF030914)
private val Blue = Color(0xFF48B8FF)
private val Red = Color(0xFFFF4038)

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.statusBarColor = android.graphics.Color.rgb(3, 9, 20)
        window.navigationBarColor = android.graphics.Color.rgb(3, 9, 20)
        setContent { MaterialTheme { JarvisNativeScreen(onModeChanged = ::updateLauncherIcon) } }
    }

    private fun updateLauncherIcon(ultron: Boolean) {
        val pm = packageManager
        val jarvis = ComponentName(this, "$packageName.JarvisLauncher")
        val ultronAlias = ComponentName(this, "$packageName.UltronLauncher")
        pm.setComponentEnabledSetting(
            if (ultron) ultronAlias else jarvis,
            PackageManager.COMPONENT_ENABLED_STATE_ENABLED,
            PackageManager.DONT_KILL_APP
        )
        pm.setComponentEnabledSetting(
            if (ultron) jarvis else ultronAlias,
            PackageManager.COMPONENT_ENABLED_STATE_DISABLED,
            PackageManager.DONT_KILL_APP
        )
    }
}

private data class ChatMessage(val role: String, val content: String)

@Composable
private fun JarvisNativeScreen(onModeChanged: (Boolean) -> Unit) {
    var ultron by remember { mutableStateOf(false) }
    var input by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    val messages = remember { mutableStateListOf(ChatMessage("assistant", "Sistemas online. Como posso ajudar?")) }
    val scope = rememberCoroutineScope()
    val accent = if (ultron) Red else Blue

    Column(Modifier.fillMaxSize().background(Brush.verticalGradient(listOf(Color(0xFF071629), Night, Color(0xFF01040A)))).statusBarsPadding().navigationBarsPadding().imePadding().padding(horizontal = 20.dp, vertical = 12.dp)) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            Column {
                Text(if (ultron) "U L T R O N" else "J.A.R.V.I.S", color = accent, fontSize = 20.sp, fontWeight = FontWeight.Bold, letterSpacing = 3.sp)
                Text("ASSISTENTE PESSOAL • NATIVO", color = Color(0xFF8299B2), fontSize = 9.sp, letterSpacing = 1.8.sp)
            }
            TextButton(onClick = { ultron = !ultron; onModeChanged(ultron) }) { Text(if (ultron) "IR PARA JARVIS" else "IR PARA ULTRON", color = accent, fontSize = 10.sp) }
        }
        Spacer(Modifier.height(10.dp))
        Box(Modifier.fillMaxWidth().weight(0.9f), contentAlignment = Alignment.Center) { NativeOrb(ultron, Modifier.fillMaxSize(0.94f)) }
        Text(if (busy) "PROCESSANDO" else "SISTEMA ${if (ultron) "ULTRON" else "JARVIS"} • ONLINE", color = accent, fontSize = 10.sp, letterSpacing = 2.sp, modifier = Modifier.align(Alignment.CenterHorizontally))
        Spacer(Modifier.height(12.dp))
        LazyColumn(Modifier.fillMaxWidth().weight(1f).clip(RoundedCornerShape(18.dp)).background(Color(0x66101D2D)).border(1.dp, accent.copy(alpha = 0.18f), RoundedCornerShape(18.dp)).padding(12.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            items(messages) { msg ->
                Column(Modifier.fillMaxWidth(), horizontalAlignment = if (msg.role == "user") Alignment.End else Alignment.Start) {
                    Text(if (msg.role == "user") "VOCÊ" else if (ultron) "ULTRON" else "JARVIS", color = accent.copy(alpha = 0.85f), fontSize = 9.sp, letterSpacing = 1.5.sp)
                    Text(msg.content, color = Color(0xFFE0ECF8), fontSize = 14.sp, lineHeight = 20.sp)
                }
            }
            if (error != null) item { Text(error!!, color = Color(0xFFFF827A), fontSize = 12.sp) }
        }
        Spacer(Modifier.height(12.dp))
        Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(Color(0xFF101E30)).border(1.dp, accent.copy(alpha = 0.35f), RoundedCornerShape(16.dp)).padding(horizontal = 14.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
            BasicTextField(value = input, onValueChange = { input = it }, modifier = Modifier.weight(1f).padding(vertical = 9.dp), textStyle = androidx.compose.ui.text.TextStyle(color = Color.White, fontSize = 14.sp), cursorBrush = Brush.linearGradient(listOf(accent, accent)), decorationBox = { inner ->
                if (input.isEmpty()) Text("Fale com o assistente...", color = Color(0xFF71859C), fontSize = 14.sp)
                inner()
            })
            TextButton(enabled = input.isNotBlank() && !busy, onClick = {
                val prompt = input.trim()
                input = ""
                messages.add(ChatMessage("user", prompt))
                busy = true
                error = null
                scope.launch {
                    try { messages.add(ChatMessage("assistant", askJarvis(messages.toList().takeLast(20)))) }
                    catch (e: Exception) { error = e.message ?: "Não foi possível conectar ao serviço de IA." }
                    finally { busy = false }
                }
            }) { Text(if (busy) "..." else "ENVIAR", color = accent, fontWeight = FontWeight.Bold, fontSize = 11.sp) }
        }
        Text("A IA usa internet. Interface e controles executados nativamente no Android.", color = Color(0xFF647A91), fontSize = 9.sp, modifier = Modifier.padding(top = 8.dp))
    }
}

@Composable
private fun NativeOrb(ultron: Boolean, modifier: Modifier = Modifier) {
    val pulse by rememberInfiniteTransition(label = "orb").animateFloat(0.94f, 1.06f, infiniteRepeatable(tween(2400, easing = FastOutSlowInEasing), RepeatMode.Reverse), label = "pulse")
    val core = if (ultron) Red else Blue
    Canvas(modifier) {
        val c = Offset(size.width / 2f, size.height / 2f)
        val radius = size.minDimension * 0.29f * pulse
        drawCircle(Brush.radialGradient(listOf(core.copy(alpha = 0.30f), core.copy(alpha = 0.07f), Color.Transparent), c, radius * 1.8f), radius * 1.8f, c)
        drawCircle(Brush.radialGradient(listOf(Color.White.copy(alpha = 0.95f), core, core.copy(alpha = 0.18f), Color.Transparent), c, radius), radius, c)
        for (i in 0..3) drawCircle(core.copy(alpha = 0.48f - i * 0.09f), radius * (1.12f + i * 0.22f), c, style = Stroke(width = if (i == 0) 2.dp.toPx() else 1.dp.toPx()))
        val points = if (ultron) 44 else 28
        for (i in 0 until points) {
            val a = (Math.PI * 2.0 * i / points).toFloat()
            val inner = radius * (1.35f + (i % 4) * 0.09f)
            val outer = radius * (1.55f + (i % 5) * 0.11f)
            val p1 = Offset(c.x + kotlin.math.cos(a) * inner, c.y + kotlin.math.sin(a) * inner)
            val p2 = Offset(c.x + kotlin.math.cos(a + 0.06f) * outer, c.y + kotlin.math.sin(a + 0.06f) * outer)
            drawLine(core.copy(alpha = 0.55f), p1, p2, strokeWidth = 1.dp.toPx())
            drawCircle(Color.White.copy(alpha = 0.8f), 1.5.dp.toPx(), p2)
        }
    }
}

private suspend fun askJarvis(history: List<ChatMessage>): String = withContext(Dispatchers.IO) {
    val connection = (URL("https://jarvis-ia-guts-cd80.vercel.app/api/chat").openConnection() as HttpURLConnection).apply {
        requestMethod = "POST"; connectTimeout = 15000; readTimeout = 90000; doOutput = true
        setRequestProperty("Content-Type", "application/json")
    }
    try {
        val array = JSONArray()
        history.filter { it.role == "user" || it.role == "assistant" }.forEach { array.put(JSONObject().put("role", it.role).put("content", it.content)) }
        val body = JSONObject().put("messages", array).put("mode", "chat").put("provider", "groq")
        connection.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
        val code = connection.responseCode
        val stream = if (code in 200..299) connection.inputStream else connection.errorStream
        val json = JSONObject(stream.bufferedReader().use { it.readText() })
        if (code !in 200..299) throw IllegalStateException(json.optString("error", "Erro HTTP $code"))
        json.optString("message").takeIf { it.isNotBlank() } ?: throw IllegalStateException("Resposta vazia do serviço de IA.")
    } finally { connection.disconnect() }
}
