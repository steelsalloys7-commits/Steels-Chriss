package com.steelschriss.wallpaper

import java.io.File
import java.security.SecureRandom
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.withContext
import org.json.JSONObject

// Reference port of src/utils/syncLogic.ts with async sync and a persistent
// ("permabind") bond store. Same algorithm as reference/python/sync_logic.py.

private const val SHARE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
private val rng = SecureRandom()

fun generateShareCode(length: Int = 8): String =
    (1..length.coerceIn(6, 16)).map { SHARE_ALPHABET[rng.nextInt(SHARE_ALPHABET.length)] }
        .joinToString("")

fun normalizeShareCode(raw: String): String =
    raw.trim().uppercase().replace(Regex("[^A-Z0-9_-]"), "")

fun isValidShareCode(raw: String): Boolean = normalizeShareCode(raw).length in 6..32

data class Snapshot(val updatedAt: Long, val data: String)

/** Last-writer-wins; ties keep local. */
fun merge(local: Snapshot, remote: Snapshot?): Snapshot =
    if (remote == null || local.updatedAt >= remote.updatedAt) local else remote

class PermaBindStore(private val file: File) {
    fun load(): Snapshot? = if (!file.exists()) null else JSONObject(file.readText()).let {
        Snapshot(it.getLong("updatedAt"), it.getString("data"))
    }

    fun save(s: Snapshot) {
        val tmp = File(file.path + ".tmp")
        tmp.writeText(JSONObject().put("updatedAt", s.updatedAt).put("data", s.data).toString())
        check(tmp.renameTo(file)) { "atomic rename failed" }
    }
}

suspend fun synchronize(
    store: PermaBindStore,
    local: Snapshot,
    pull: suspend () -> Snapshot?,
    push: suspend (Snapshot) -> Unit,
): Snapshot = coroutineScope {
    val remoteD = async { pull() }
    val diskD = async(Dispatchers.IO) { store.load() }
    val remote = remoteD.await()
    val winner = merge(merge(local, diskD.await()), remote)
    withContext(Dispatchers.IO) { store.save(winner) }
    if (winner !== remote) push(winner)
    winner
}
