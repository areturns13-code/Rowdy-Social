// X-style timeline ranking in Java (X services run Scala/Java on the JVM).
import java.util.*;
public class FeedRanker {
  public record Post(String id,String mode,int likes,int reposts,int comments,long createdAt){}
  public static double score(Post p,long nowMs){
    double ageH=Math.max(0,(nowMs-p.createdAt())/3600000.0);
    return (p.likes()*3+p.reposts()*5+p.comments()*4)/(1+ageH);
  }
  public static List<Post> rank(List<Post> posts,String mode,long nowMs){
    List<Post> out=new ArrayList<>();
    for(Post p:posts) if(p.mode().equals(mode)) out.add(p); // kids/adult never mix
    out.sort((a,b)->Double.compare(score(b,nowMs),score(a,nowMs)));
    return out;
  }
  public static boolean canDmKids(String to,List<String> approved){
    return approved.stream().anyMatch(a->a.equalsIgnoreCase(to));
  }
}
