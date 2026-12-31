// Android native layer in Kotlin (Instagram/X Android apps are Kotlin).
package com.rowdysocial.app
data class Post(val id:String,val mode:String,val author:String,val text:String,
                val likes:Int,val reposts:Int,val comments:Int,val createdAt:Long)
class FeedViewModel {
  companion object { const val MAX_POST_CHARS = 500 }
  fun hashtags(text:String): List<String> =
    Regex("#[A-Za-z0-9_]+").findAll(text).map{it.value.lowercase()}.distinct().toList()
  fun validate(mode:String,text:String): Result<String> {
    val body = text.trim().take(MAX_POST_CHARS)
    if (body.isEmpty()) return Result.failure(IllegalArgumentException("Write something first."))
    if (mode=="kids" && body.contains("http")) return Result.failure(IllegalArgumentException("Kids Safe: no outside links."))
    return Result.success(body)
  }
  fun timeline(posts:List<Post>,mode:String,nowMs:Long): List<Post> =
    posts.filter{it.mode==mode}.sortedByDescending{ score(it,nowMs) }
  private fun score(p:Post,nowMs:Long): Double {
    val ageH = maxOf(0.0,(nowMs-p.createdAt)/3600000.0)
    return (p.likes*3+p.reposts*5+p.comments*4)/(1+ageH)
  }
  fun canDmKids(to:String,approved:List<String>): Boolean =
    approved.any{it.equals(to,ignoreCase=true)}
}
