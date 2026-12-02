"use client";

import { ProfileFrame } from "@/components/common/profile-frame";
import Link from "next/link";
import { motion } from "framer-motion";
import { ANIMATION_VARIANTS } from "@/lib/constants";
import { ScrollReveal, GradientText } from "@/components/animations";

export function About() {
  return (
    <section className="py-20 px-4 glow">
      <div className="container mx-auto max-w-6xl">
        <ScrollReveal delay={0.1}>
          <motion.div
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 0.3 }}
            variants={ANIMATION_VARIANTS.fadeUp}
            className="text-center mb-12"
          >
            <h2 className="text-4xl md:text-5xl font-display font-bold mb-4">
              About <GradientText>Me</GradientText>
            </h2>
            <p className="text-muted-foreground text-lg max-w-2xl mx-auto">
              A DevOps engineer who turns fragile, manual setups into automated, repeatable infrastructure.
            </p>
          </motion.div>
        </ScrollReveal>

        <motion.div
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.3 }}
          variants={ANIMATION_VARIANTS.fadeUp}
          transition={{ delay: 0.2 }}
          className="grid md:grid-cols-2 gap-12 items-center"
        >
          <div className="space-y-4">
            <p className="text-lg leading-relaxed">
              Hi! I&apos;m Abdullah Sameh, a DevOps engineer and Computer Science student at
              Minoufia University in Egypt. I like building systems that anyone can run, repeat,
              and fix.
            </p>
            <p className="text-lg leading-relaxed">
              My projects are my experience:
            </p>
            <ul className="space-y-3 text-lg leading-relaxed list-disc pl-6">
              <li>
                <strong>Train Ticket on AWS:</strong> I run a 40+ microservice benchmark on EKS
                like a real product, with Terraform, Argo CD GitOps, Karpenter, canary releases
                through Argo Rollouts, and signed images enforced by Kyverno.
              </li>
              <li>
                <strong>Mastodon on Kubernetes:</strong> My first cluster, with a highly available
                self-hosted data layer, a full LGTM observability stack, and a read-only AI SRE
                assistant.
              </li>
              <li>
                <strong>3-tier MERN e-commerce on AWS:</strong> Built with Terraform, Packer, and
                CodeDeploy, and monitored with Grafana Cloud over AWS PrivateLink.
              </li>
            </ul>
            <p className="text-lg leading-relaxed">
              I hold the AWS Certified Solutions Architect – Associate and Cloud Practitioner
              certifications. I care about automation first, secure defaults, and observability
              that explains why something broke.
            </p>
            <p className="text-lg leading-relaxed">
              I&apos;m open to DevOps, Cloud, and SRE roles and internships (remote, hybrid, or
              on-site), and I also take freelance work. You can reach me through the{" "}
              <Link href="/contact" className="text-primary underline underline-offset-4">
                contact page
              </Link>
              .
            </p>
          </div>

          <ProfileFrame />
        </motion.div>
      </div>
    </section>
  );
}
