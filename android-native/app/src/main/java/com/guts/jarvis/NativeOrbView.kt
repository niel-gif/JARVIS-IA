package com.guts.jarvis

import android.content.Context
import android.opengl.GLES20
import android.opengl.GLSurfaceView
import android.graphics.PixelFormat
import android.opengl.Matrix
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.FloatBuffer
import java.util.Random
import javax.microedition.khronos.egl.EGLConfig
import javax.microedition.khronos.opengles.GL10
import kotlin.math.*

/**
 * Real-time native OpenGL ES orb. No WebView, browser canvas or bitmap animation.
 * Procedural 3D plasma shell, wire geometry, orbital arcs and suspended particles.
 */
class NativeOrbView(context: Context, ultron: Boolean) : GLSurfaceView(context) {
    private val orbRenderer = OrbRenderer(ultron)
    init {
        setEGLContextClientVersion(2)
        setEGLConfigChooser(8, 8, 8, 8, 16, 0)
        holder.setFormat(PixelFormat.TRANSLUCENT)
        setZOrderOnTop(true)
        setRenderer(orbRenderer)
        renderMode = RENDERMODE_CONTINUOUSLY
        preserveEGLContextOnPause = true
    }
    fun setUltron(enabled: Boolean) { orbRenderer.ultron = enabled }
    override fun onPause() { super.onPause() }
    override fun onResume() { super.onResume() }

    private class OrbRenderer(initialUltron: Boolean) : Renderer {
        @Volatile var ultron = initialUltron
        private var program = 0
        private var sphere: FloatBuffer? = null
        private var sphereCount = 0
        private var rings: FloatBuffer? = null
        private var ringCount = 0
        private var particles: FloatBuffer? = null
        private var particleCount = 0
        private val projection = FloatArray(16)
        private val view = FloatArray(16)
        private val model = FloatArray(16)
        private val mvp = FloatArray(16)
        private var start = System.nanoTime()
        private var position = -1
        private var normal = -1
        private var matrix = -1
        private var timeLoc = -1
        private var colorLoc = -1
        private var modeLoc = -1

        override fun onSurfaceCreated(gl: GL10?, config: EGLConfig?) {
            GLES20.glClearColor(0f, 0f, 0f, 0f)
            GLES20.glEnable(GLES20.GL_BLEND)
            GLES20.glBlendFunc(GLES20.GL_SRC_ALPHA, GLES20.GL_ONE)
            GLES20.glEnable(GLES20.GL_DEPTH_TEST)
            // A shader/driver failure must not terminate the whole Android app.
            program = runCatching { link(VERTEX, FRAGMENT) }.getOrDefault(0)
            if (program != 0) {
                position = GLES20.glGetAttribLocation(program, "aPosition")
                normal = GLES20.glGetAttribLocation(program, "aNormal")
                matrix = GLES20.glGetUniformLocation(program, "uMvp")
                timeLoc = GLES20.glGetUniformLocation(program, "uTime")
                colorLoc = GLES20.glGetUniformLocation(program, "uColor")
                modeLoc = GLES20.glGetUniformLocation(program, "uMode")
                buildSphere()
                buildRings()
                buildParticles()
            }
            start = System.nanoTime()
        }

        override fun onSurfaceChanged(gl: GL10?, width: Int, height: Int) {
            GLES20.glViewport(0, 0, width, height)
            Matrix.perspectiveM(projection, 0, 38f, width.toFloat() / max(1, height), .1f, 30f)
            Matrix.setLookAtM(view, 0, 0f, 0f, 5.4f, 0f, 0f, 0f, 0f, 1f, 0f)
        }

        override fun onDrawFrame(gl: GL10?) {
            val t = (System.nanoTime() - start) / 1_000_000_000f
            val red = ultron
            val r = if (red) 1f else .20f
            val g = if (red) .10f else .68f
            val b = if (red) .08f else 1f
            GLES20.glClear(GLES20.GL_COLOR_BUFFER_BIT or GLES20.GL_DEPTH_BUFFER_BIT)
            if (program == 0) return
            GLES20.glUseProgram(program)
            GLES20.glUniform1f(timeLoc, t)
            GLES20.glUniform3f(colorLoc, r, g, b)
            GLES20.glUniform1f(modeLoc, if (red) 1f else 0f)
            Matrix.setIdentityM(model, 0)
            Matrix.rotateM(model, 0, t * if (red) 9f else 7f, .25f, 1f, .18f)
            Matrix.scaleM(model, 0, 1.0f + .018f * sin(t * 2f), 1.0f + .018f * sin(t * 2f), 1.0f)
            drawMesh(sphere, sphereCount, GLES20.GL_TRIANGLES, model)
            // Rotating holographic rings at different inclinations.
            GLES20.glDisable(GLES20.GL_DEPTH_TEST)
            for (i in 0..3) {
                Matrix.setIdentityM(model, 0)
                Matrix.rotateM(model, 0, t * (if (i % 2 == 0) 13f else -9f) + i * 43f, .2f + i * .31f, 1f, .3f)
                Matrix.scaleM(model, 0, 1.27f + i * .105f, 1.27f + i * .105f, 1f)
                GLES20.glUniform3f(colorLoc, r * .8f, g * .9f, b)
                drawMesh(rings, ringCount, GLES20.GL_LINE_STRIP, model)
            }
            // Fine suspended motes create depth and parallax around the core.
            Matrix.setIdentityM(model, 0)
            Matrix.rotateM(model, 0, -t * 5f, .3f, 1f, .1f)
            GLES20.glUniform3f(colorLoc, r, g, b)
            drawMesh(particles, particleCount, GLES20.GL_POINTS, model)
            GLES20.glEnable(GLES20.GL_DEPTH_TEST)
        }

        private fun drawMesh(buffer: FloatBuffer?, count: Int, kind: Int, transform: FloatArray) {
            if (buffer == null || count == 0) return
            Matrix.multiplyMM(mvp, 0, view, 0, transform, 0)
            Matrix.multiplyMM(mvp, 0, projection, 0, mvp, 0)
            GLES20.glUniformMatrix4fv(matrix, 1, false, mvp, 0)
            buffer.position(0)
            GLES20.glEnableVertexAttribArray(position)
            GLES20.glVertexAttribPointer(position, 3, GLES20.GL_FLOAT, false, 6 * 4, buffer)
            buffer.position(3)
            GLES20.glEnableVertexAttribArray(normal)
            GLES20.glVertexAttribPointer(normal, 3, GLES20.GL_FLOAT, false, 6 * 4, buffer)
            GLES20.glDrawArrays(kind, 0, count)
            GLES20.glDisableVertexAttribArray(position)
            GLES20.glDisableVertexAttribArray(normal)
        }

        private fun buildSphere() {
            // Primitive arrays avoid hundreds of thousands of boxed Float allocations at launch.
            val lat = 48
            val lon = 72
            val data = FloatArray(lat * lon * 6 * 6)
            var offset = 0
            fun put(p: FloatArray) {
                for (value in p) data[offset++] = value
            }
            for (y in 0 until lat) for (x in 0 until lon) {
                val a0 = -PI / 2 + PI * y / lat
                val a1 = -PI / 2 + PI * (y + 1) / lat
                val b0 = 2 * PI * x / lon
                val b1 = 2 * PI * (x + 1) / lon
                val p00 = point(a0, b0); val p01 = point(a0, b1)
                val p10 = point(a1, b0); val p11 = point(a1, b1)
                put(p00); put(p10); put(p11)
                put(p00); put(p11); put(p01)
            }
            sphereCount = offset / 6
            sphere = floats(data)
        }
        private fun point(a: Double, b: Double): FloatArray {
            val x = cos(a) * cos(b); val y = sin(a); val z = cos(a) * sin(b)
            return floatArrayOf((x * 1.0).toFloat(), (y * 1.0).toFloat(), (z * 1.0).toFloat(), x.toFloat(), y.toFloat(), z.toFloat())
        }
        private fun add(out: MutableList<Float>, p: FloatArray) { p.forEach { out.add(it) } }

        private fun buildRings() {
            val out = FloatArray(181 * 6)
            var offset = 0
            for (i in 0..180) {
                val a = i * PI / 90
                out[offset++] = cos(a).toFloat()
                out[offset++] = sin(a).toFloat()
                out[offset++] = 0f
                out[offset++] = 0f
                out[offset++] = 0f
                out[offset++] = 1f
            }
            ringCount = out.size / 6
            rings = floats(out)
        }
        private fun buildParticles() {
            val random = Random(71)
            val count = if (ultron) 1800 else 520
            val out = FloatArray(count * 6)
            var offset = 0
            repeat(count) {
                val z = random.nextDouble() * 2 - 1
                val a = random.nextDouble() * 2 * PI
                val radius = 1.34 + random.nextDouble() * .48
                val q = sqrt(1 - z * z)
                val x = cos(a) * q; val y = z; val zz = sin(a) * q
                out[offset++] = (x * radius).toFloat()
                out[offset++] = (y * radius).toFloat()
                out[offset++] = (zz * radius).toFloat()
                out[offset++] = x.toFloat()
                out[offset++] = y.toFloat()
                out[offset++] = zz.toFloat()
            }
            particleCount = count
            particles = floats(out)
        }
        private fun floats(values: FloatArray): FloatBuffer {
            val b = ByteBuffer.allocateDirect(values.size * 4).order(ByteOrder.nativeOrder()).asFloatBuffer()
            b.put(values); b.position(0); return b
        }
        private fun link(vs: String, fs: String): Int {
            fun shader(type: Int, source: String): Int {
                val s = GLES20.glCreateShader(type)
                GLES20.glShaderSource(s, source); GLES20.glCompileShader(s)
                val ok = IntArray(1); GLES20.glGetShaderiv(s, GLES20.GL_COMPILE_STATUS, ok, 0)
                check(ok[0] == GLES20.GL_TRUE) { GLES20.glGetShaderInfoLog(s) }
                return s
            }
            val p = GLES20.glCreateProgram()
            GLES20.glAttachShader(p, shader(GLES20.GL_VERTEX_SHADER, vs))
            GLES20.glAttachShader(p, shader(GLES20.GL_FRAGMENT_SHADER, fs))
            GLES20.glLinkProgram(p)
            val ok = IntArray(1); GLES20.glGetProgramiv(p, GLES20.GL_LINK_STATUS, ok, 0)
            check(ok[0] == GLES20.GL_TRUE) { GLES20.glGetProgramInfoLog(p) }
            return p
        }

        companion object {
            private const val VERTEX = """
                uniform mat4 uMvp;
                uniform float uTime;
                attribute vec3 aPosition;
                attribute vec3 aNormal;
                varying vec3 vN;
                varying vec3 vP;
                void main() {
                  vec3 p = aPosition;
                  float wave = sin(p.x*9.0 + p.z*7.0 + uTime*1.1) * cos(p.y*11.0-uTime*.8);
                  p += aNormal * wave * .025;
                  vN = aNormal;
                  vP = p;
                  gl_Position = uMvp * vec4(p,1.0);
                  gl_PointSize = 2.2;
                }
            """
            private const val FRAGMENT = """
                precision mediump float;
                uniform float uTime;
                uniform float uMode;
                uniform vec3 uColor;
                varying vec3 vN;
                varying vec3 vP;
                void main() {
                  vec3 n = normalize(vN);
                  float bands = sin(vP.x*18.0 + sin(vP.y*13.0+uTime)*2.0 + uTime*.7)
                              * cos(vP.z*17.0-vP.y*9.0-uTime*.55);
                  float fil = pow(max(0.0, 1.0-abs(bands)*.55), 5.0);
                  float rim = pow(1.0-abs(dot(n,vec3(0.0,0.0,1.0))), 2.4);
                  float pulse = .88 + .12*sin(uTime*2.0);
                  vec3 deep = uColor*(.10 + .20*abs(bands));
                  vec3 hot = mix(uColor,vec3(1.0),.42)*fil*.85;
                  vec3 edge = mix(uColor,vec3(1.0),.35)*rim*.72;
                  vec3 col = (deep+hot+edge)*pulse;
                  float alpha = .24 + rim*.48 + fil*.25;
                  gl_FragColor = vec4(col,alpha);
                }
            """
        }
    }
}
