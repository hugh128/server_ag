// src/faq/faq.service.ts
import { Injectable, NotFoundException } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { Repository }       from 'typeorm'
import { Faq } from './entities/faq.entity'

@Injectable()
export class FaqService {
  constructor(
    @InjectRepository(Faq)
    private faqRepo: Repository<Faq>,
  ) {}

  findAll() {
    return this.faqRepo.find({
      order: { categoria: 'ASC', orden: 'ASC' },
    })
  }

  create(body: {
    pregunta: string
    respuesta: string
    categoria?: string
    orden?: number
  }) {
    return this.faqRepo.save(
      this.faqRepo.create({
        pregunta:  body.pregunta,
        respuesta: body.respuesta,
        categoria: body.categoria ?? 'General',
        orden:     body.orden     ?? 0,
      })
    )
  }

  async update(id: string, campos: Partial<Faq>) {
    const faq = await this.faqRepo.findOne({ where: { id } })
    if (!faq) throw new NotFoundException('FAQ no encontrada')

    const { id: _id, ...camposSinId } = campos
    Object.assign(faq, camposSinId)
    await this.faqRepo.save(faq)
    return { ok: true }
  }

  async remove(id: string) {
    const faq = await this.faqRepo.findOne({ where: { id } })
    if (!faq) throw new NotFoundException('FAQ no encontrada')
    await this.faqRepo.remove(faq)
    return { ok: true }
  }
}
