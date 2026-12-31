// X-style timeline service in Scala (X's core services are Scala).
object TimelineService {
  case class Post(id: String, mode: String, author: String, text: String,
                  likes: Int, reposts: Int, comments: Int, createdAt: Long)
  val MaxPostChars = 500
  def hashtags(text: String): List[String] =
    "#[A-Za-z0-9_]+".r.findAllIn(text).map(_.toLowerCase).toList.distinct
  def score(p: Post, nowMs: Long): Double = {
    val ageH = math.max(0.0, (nowMs - p.createdAt) / 3600000.0)
    (p.likes * 3 + p.reposts * 5 + p.comments * 4) / (1 + ageH)
  }
  def timeline(posts: List[Post], mode: String, nowMs: Long): List[Post] =
    posts.filter(_.mode == mode).sortBy(p => -score(p, nowMs))
  def validate(mode: String, text: String): Either[String, String] = {
    val body = text.trim.take(MaxPostChars)
    if (body.isEmpty) Left("Write something first.")
    else if (mode == "kids" && body.contains("http")) Left("Kids Safe: no outside links.")
    else Right(body)
  }
}
